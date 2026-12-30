import type { Database } from "@catalyst-v2/db";
import { randomUUID } from "node:crypto";

import type { Contract } from "@catalyst-v2/db/generated8";
import type {
  DocumentSubmissionStatus,
} from "@catalyst-v2/db/generated";
import { all, and, not, or, type CollectionRowOf, type Condition, type ModelAccessor } from "@prisma/orm-postgres/orm-client";
import type { AuditInput } from "@core/modules/audit/audit.public";
import { maxFileBytes } from "@core/modules/documents/documents.public";
import { clearanceEvidenceKinds } from "@core/modules/placements/placements.public";
import type { ClearanceEvidenceKind } from "@core/modules/placements/placements.public";
import type {
  DiscardUploadRecordInput,
  FolderClearanceState,
  FolderDraftFileRow,
  FolderDraftRow,
  InitialRequirementsClearanceInput,
  RecordPhysicalReceiptInput,
  RecordPhysicalReceiptResult,
  RemoveRequirementDraftRecordInput,
  RemoveRequirementDraftRecordResult,
  RequirementsRepositoryContract,
  ReviewRequirementInput,
  ReviewRequirementResult,
  SaveRequirementDraftRecordInput,
  SaveRequirementDraftRecordResult,
  SubmitRequirementFolderRecordInput,
  SubmitRequirementFolderRecordResult,
  SubmitRequirementRecordInput,
  SubmitRequirementRecordResult,
  UpdateRequirementModeInput,
  UpdateRequirementModeResult,
} from "@core/modules/requirements/application/ports/requirements-repository";
import type { RequirementsDatabaseReason } from "@core/modules/requirements/application/requirements-errors";
import {
  isRequirementsError,
  requirementsConflictError,
  requirementsDatabaseError,
  requirementsForbiddenError,
  requirementsNotFoundError,
  requirementsValidationError,
} from "@core/modules/requirements/application/requirements-errors";
import {
  requirementFileProblemFacts,
  requirementFormatProfile,
  requirementStageOf,
} from "@core/modules/requirements/domain/requirements-view";
import type { RequirementFacts } from "@core/modules/requirements/domain/requirements-view";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import {
  requirementSubmissionModeOf,
  submissionRequirementSatisfied,
} from "@core/shared/requirement-mode";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Result } from "effect";
import type { Schema } from "effect";

import {
  aggregateMinutesRowSchema,
  clearanceRequirementRowSchema,
  clearanceSubmissionRowSchema,
  discardFileRowSchema,
  draftFileRowSchema,
  enrollmentRecordSchema,
  folderFileRowSchema,
  folderPlacementRowSchema,
  folderSubmissionRowSchema,
  idRowSchema,
  idSlugRowSchema,
  placementLookupRowSchema,
  placementRecordSchema,
  requirementAdviserScopeSchema,
  requirementLookupRowSchema,
  requirementRecordSchema,
  submissionDetailRowSchema,
  templateFileRowSchema,
  templateRequirementRowSchema,
  templateVersionRowSchema,
  uploadFileRowSchema,
  versionNoRowSchema,
} from "./requirements-row-schemas";

const decode = <A, E>(schema: Schema.Codec<A, E>, row: E) =>
  Result.getOrThrow(decodeRowResult(schema, row));

type TransactionClient = DatabaseClient;

const asRequirementsError = (
  cause: unknown,
  reason: RequirementsDatabaseReason
) => {
  if (isRequirementsError(cause)) {
    return cause;
  }

  if (cause instanceof Error && isRequirementsError(cause.cause)) {
    return cause.cause;
  }

  return requirementsDatabaseError(reason, cause);
};

const ongoingStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

const terminalStatuses = ["completed", "cancelled", "terminated"] as const;

const internalRequirementPrefixes = [
  "clearance-folder-",
  "narrative-report-",
] as const;

const isoOf = (value: Date | null | undefined) =>
  value === null || value === undefined ? null : value.toISOString();

const dateKeyOf = (value: Date | null | undefined) =>
  value === null || value === undefined
    ? null
    : value.toISOString().slice(0, 10);

const requireActorId = (actorId: string) => {
  const parsed = toBigIntId(actorId);

  if (parsed === null) {
    throw requirementsValidationError("student_record_not_found");
  }

  return parsed;
};

const hasActiveAdviserPlacementScope = async (
  client: TransactionClient,
  input: {
    actorId: bigint;
    programId: bigint;
    sectionId: bigint | null;
    termId: bigint | null;
  }
) => {
  type AssignmentPredicate = (
    x: ModelAccessor<Contract, "AdviserAssignment", "public">
  ) => Condition<Contract>;

  const ors: AssignmentPredicate[] = [];

  if (input.termId !== null) {
    ors.push((x) =>
      and(
        x.programId.eq(input.programId),
        x.sectionId.eq(null),
        x.termId.eq(input.termId)
      )
    );
  }

  if (input.sectionId !== null) {
    ors.push((x) =>
      and(
        or(
          x.programId.eq(input.programId),
          and(
            x.programId.eq(null),
            x.section.some((section) => section.programId.eq(input.programId))
          )
        ),
        x.sectionId.eq(input.sectionId),
        ...(input.termId === null ? [] : [x.termId.eq(input.termId)])
      )
    );
  }

  if (ors.length === 0) {
    return false;
  }

  const assignment = await client.orm.public.AdviserAssignment
    .where((x) =>
      and(
        x.adviserId.eq(input.actorId),
        or(...ors),
        x.revokedAt.eq(null),
        x.status.eq("active")
      )
    )
    .select("id")
    .first();

  return assignment !== null;
};

const placementTermIdOf = (row: {
  enrollment: { termId: bigint } | null;
  section: { termId: bigint } | null;
}) => row.enrollment?.termId ?? row.section?.termId ?? null;

const enrollmentSelect = (q: Database["orm"]["public"]["Enrollment"]) => q.select('id', 'programId', 'sectionId', 'termId', 'yearLevel').include('program', (r) => r.select('abbreviation')).include('section', (r) => r.select('generatedName')).include('term', (r) => r.select('name'));

const placementSelect = (q: Database["orm"]["public"]["Placement"]) => q.select('carryOverMinutes', 'id', 'pefThresholdHoursSnapshot', 'requiredHoursSnapshot', 'slug', 'status').include('company', (r) => r.select('registeredName')).include('enrollment', (r) => r.with(enrollmentSelect));

const requirementSubmissionsSelect = (
  q: Database["orm"]["public"]["DocumentSubmission"]
) =>
  q
    .select(
      "approvedVersionId",
      "createdAt",
      "id",
      "physicalReceivedAt",
      "physicalReceivedNote",
      "requirementTemplateId",
      "reviewFeedback",
      "reviewedAt",
      "slug",
      "status",
      "submittedAt"
    )
    .include("documentSubmissionVersions", (v) =>
      v
        .orderBy([(x) => x.versionNo.asc()])
        .select("createdAt", "id", "isCurrent", "submissionNotes", "versionNo")
        .include("file", (f) =>
          f.select("originalFilename", "sizeBytes", "slug")
        )
    )
    .include("physicalReceivedBy", (u) => u.select("name"))
    .include("requirementTemplate", (t) => t.select("versionNo"))
    .include("reviewedBy", (u) => u.select("name"));

const requirementSelect = (q: Database["orm"]["public"]["Requirement"]) =>
  q
    .select(
      "allowedFileFormats",
      "deadline",
      "id",
      "instructions",
      "isRequired",
      "name",
      "scopeProgramId",
      "scopeSectionId",
      "scopeTermId",
      "scopeYearLevel",
      "slug",
      "stage",
      "submissionMode"
    )
    .include("documentSubmissions", (s) =>
      s
        .orderBy([(x) => x.createdAt.desc(), (x) => x.id.desc()])
        .with(requirementSubmissionsSelect)
    )
    .include("requirementTemplates", (t) =>
      t
        .orderBy([(x) => x.versionNo.asc()])
        .select("createdAt", "id", "variant", "versionNo")
        .include("file", (f) =>
          f.select("originalFilename", "scanStatus", "sizeBytes", "slug")
        )
    )
    .include("scopeProgram", (p) => p.select("abbreviation", "name"))
    .include("scopeSection", (s) => s.select("generatedName"))
    .include("scopeTerm", (t) => t.select("code", "name"));

const submissionDetailSelect = (q: Database["orm"]["public"]["DocumentSubmission"]) => q.select('approvedVersionId', 'physicalReceivedAt', 'physicalReceivedById', 'physicalReceivedNote', 'requirementTemplateId', 'id', 'reviewFeedback', 'reviewedAt', 'slug', 'status', 'submittedAt').include('requirementTemplate', (r) => r.select('id', 'versionNo')).include('documentSubmissionVersions', (r) => r.select('createdAt', 'id', 'isCurrent', 'versionNo').include('file', (r) => r.select('mimeType', 'originalFilename', 'scanStatus', 'sizeBytes', 'slug')).orderBy([(x) => x.versionNo.desc()]));

const findLatestEnrollment = async (db: DatabaseClient, studentId: bigint) => {
  const row =
    (await db.orm.public.Enrollment.where((x) => and(x.status.eq("enrolled"), x.studentId.eq(studentId))).with(enrollmentSelect).orderBy([(x) => x.enrolledAt.desc(), (x) => x.id.desc()]).first()) ??
    (await db.orm.public.Enrollment.where((x) => x.studentId.eq(studentId)).with(enrollmentSelect).orderBy([(x) => x.enrolledAt.desc(), (x) => x.id.desc()]).first());

  return row === null ? null : decode(enrollmentRecordSchema, row);
};

const findCurrentPlacement = async (db: DatabaseClient, studentId: bigint) => {
  const row =
    (await db.orm.public.Placement.where((x) => and(x.status.in([...ongoingStatuses]), x.studentId.eq(studentId))).with(placementSelect).orderBy([(x) => x.confirmedAt.desc()]).first()) ??
    (await db.orm.public.Placement.where((x) => and(x.status.in([...terminalStatuses]), x.studentId.eq(studentId))).with(placementSelect).orderBy([(x) => x.confirmedAt.desc()]).first());

  return row === null ? null : decode(placementRecordSchema, row);
};

const requirementsWhereFor = (enrollment: {
  programId: bigint;
  sectionId: bigint | null;
  termId: bigint;
  yearLevel: number;
}) => (x: ModelAccessor<Contract, "Requirement", "public">): Condition<Contract> =>
  and(
    x.isCurrent.eq(true),
    x.status.eq("active"),
    not(or(...internalRequirementPrefixes.map((prefix) => x.slug.like(`${prefix}%`)))),
    or(x.scopeTermId.eq(null), x.scopeTermId.eq(enrollment.termId)),
    or(x.scopeProgramId.eq(null), x.scopeProgramId.eq(enrollment.programId)),
    or(x.scopeYearLevel.eq(null), x.scopeYearLevel.eq(enrollment.yearLevel)),
    enrollment.sectionId === null
      ? x.scopeSectionId.eq(null)
      : or(x.scopeSectionId.eq(null), x.scopeSectionId.eq(enrollment.sectionId))
  );

const readStudentRequirements = async (
  db: DatabaseClient,
  input: { userId: string }
) => {
  const studentId = toBigIntId(input.userId);

  if (studentId === null) {
    return { enrollment: null, placement: null, requirements: [] };
  }

  const placement = await findCurrentPlacement(db, studentId);

  const enrollmentRecord =
    placement?.enrollment ?? (await findLatestEnrollment(db, studentId));

  if (enrollmentRecord === null) {
    return {
      enrollment: null,
      placement:
        placement === null
          ? null
          : {
              approvedMinutes: 0,
              carryOverMinutes: placement.carryOverMinutes,
              companyName: placement.company.registeredName,
              id: String(placement.id),
              officialMinutes: placement.carryOverMinutes,
              pefThresholdHoursSnapshot: placement.pefThresholdHoursSnapshot,
              requiredHoursSnapshot: placement.requiredHoursSnapshot,
              slug: placement.slug,
              status: placement.status,
            },
      requirements: [],
    };
  }

  const scopeParts = [
    enrollmentRecord.program.abbreviation,
    enrollmentRecord.section?.generatedName ?? "",
    enrollmentRecord.term.name,
  ].filter((part) => part.trim().length > 0);

  const enrollment = {
    id: String(enrollmentRecord.id),
    programId: String(enrollmentRecord.programId),
    scopeLabel: scopeParts.join(" · "),
    sectionId:
      enrollmentRecord.sectionId === null
        ? null
        : String(enrollmentRecord.sectionId),
    termId: String(enrollmentRecord.termId),
    yearLevel: enrollmentRecord.yearLevel,
  };

  const approvedMinutes =
    placement === null
      ? 0
      : (decode(
          aggregateMinutesRowSchema,
          await db.orm.public.TimeRecord.where((x) => and(x.placementId.eq(placement.id), x.status.eq("approved"))).aggregate((a) => ({ sum_renderedMinutes: a.sum('renderedMinutes') }))
        )._sum.renderedMinutes ?? 0);

  const placementFacts =
    placement === null
      ? null
      : {
          approvedMinutes,
          carryOverMinutes: placement.carryOverMinutes,
          companyName: placement.company.registeredName,
          id: String(placement.id),
          officialMinutes: approvedMinutes + placement.carryOverMinutes,
          pefThresholdHoursSnapshot: placement.pefThresholdHoursSnapshot,
          requiredHoursSnapshot: placement.requiredHoursSnapshot,
          slug: placement.slug,
          status: placement.status,
        };

  const records = await db.orm.public.Requirement
    .where(requirementsWhereFor(enrollmentRecord))
    .with(requirementSelect)
    .include("documentSubmissions", (r) =>
      r
        .where((x) =>
          x.placementId.eq(placement?.id ?? BigInt(-1))
          && x.studentId.eq(studentId)
        )
        .with(requirementSubmissionsSelect)
        .orderBy([(x) => x.createdAt.desc(), (x) => x.id.desc()])
    )
    .orderBy([(x) => x.id.asc()])
    .all();

  const requirements: RequirementFacts[] = records.map((recordInput) => {
    const record = decode(requirementRecordSchema, recordInput);

    const hasScope =
      record.scopeTermId !== null ||
      record.scopeProgramId !== null ||
      record.scopeYearLevel !== null ||
      record.scopeSectionId !== null;

    return {
      allowedFileFormats: record.allowedFileFormats,
      deadline: dateKeyOf(record.deadline),
      id: String(record.id),
      instructions: record.instructions,
      isRequired: record.isRequired,
      name: record.name,
      scope: hasScope
        ? {
            programAbbreviation: record.scopeProgram?.abbreviation ?? null,
            programName: record.scopeProgram?.name ?? null,
            sectionName: record.scopeSection?.generatedName ?? null,
            termName: record.scopeTerm?.name ?? record.scopeTerm?.code ?? null,
            yearLevel: record.scopeYearLevel,
          }
        : null,
      slug: record.slug,
      stage: requirementStageOf(record.stage),
      submissionMode: record.submissionMode,
      submissions: record.documentSubmissions.map((submission) => ({
        approvedVersionId:
          submission.approvedVersionId === null
            ? null
            : String(submission.approvedVersionId),
        createdAt: submission.createdAt.toISOString(),
        id: String(submission.id),
        physicalReceivedAt: isoOf(submission.physicalReceivedAt),
        physicalReceivedByName: submission.physicalReceivedBy?.name ?? null,
        physicalReceivedNote: submission.physicalReceivedNote,
        requirementTemplateId:
          submission.requirementTemplateId === null
            ? null
            : String(submission.requirementTemplateId),
        requirementTemplateVersionNo:
          submission.requirementTemplate?.versionNo ?? null,
        reviewFeedback: submission.reviewFeedback,
        reviewedAt: isoOf(submission.reviewedAt),
        reviewerName: submission.reviewedBy?.name ?? null,
        slug: submission.slug,
        status: submission.status,
        submittedAt: isoOf(submission.submittedAt),
        versions: submission.documentSubmissionVersions.map((version) => ({
          createdAt: version.createdAt.toISOString(),
          documentId: version.file.slug,
          fileName: version.file.originalFilename,
          id: String(version.id),
          isCurrent: version.isCurrent,
          notes: version.submissionNotes,
          sizeBytes: Number(version.file.sizeBytes),
          versionNo: version.versionNo,
        })),
      })),
      templates: record.requirementTemplates.map((template) => ({
        documentId: template.file.slug,
        fileName: template.file.originalFilename,
        id: String(template.id),
        publishedAt: template.createdAt.toISOString(),
        scanStatus: template.file.scanStatus,
        sizeBytes: Number(template.file.sizeBytes),
        versionNo: template.versionNo,
      })),
    };
  });

  return { enrollment, placement: placementFacts, requirements };
};

const initialRequirementsWhereFor = (input: {
  includeFinal: boolean;
  programId: bigint;
  sectionId: bigint | null;
  termId: bigint | null;
  yearLevel: number | null;
}) => (x: ModelAccessor<Contract, "Requirement", "public">): Condition<Contract> =>
  and(
    x.isCurrent.eq(true),
    x.isRequired.eq(true),
    input.includeFinal
      ? x.stage.in(["pre_deployment", "during", "completion"])
      : x.stage.eq("pre_deployment"),
    x.status.eq("active"),
    not(or(...internalRequirementPrefixes.map((prefix) => x.slug.like(`${prefix}%`)))),
    input.termId === null
      ? x.scopeTermId.eq(null)
      : or(x.scopeTermId.eq(null), x.scopeTermId.eq(input.termId)),
    or(x.scopeProgramId.eq(null), x.scopeProgramId.eq(input.programId)),
    input.yearLevel === null
      ? x.scopeYearLevel.eq(null)
      : or(x.scopeYearLevel.eq(null), x.scopeYearLevel.eq(input.yearLevel)),
    input.sectionId === null
      ? x.scopeSectionId.eq(null)
      : or(x.scopeSectionId.eq(null), x.scopeSectionId.eq(input.sectionId))
  );

const requirementSubmissionSatisfied = (
  requirement: { submissionMode: string },
  submission: {
    approvedVersionId: bigint | null;
    physicalReceivedAt: Date | null;
    status: string;
  }
) => {
  if (submission.status === "waived") {
    return true;
  }

  return submissionRequirementSatisfied({
    digitalApproved:
      submission.status === "approved" && submission.approvedVersionId !== null,
    mode: requirementSubmissionModeOf(requirement.submissionMode),
    physicalReceived: submission.physicalReceivedAt !== null,
  });
};

const clearanceScope = (input: InitialRequirementsClearanceInput) => {
  const placementId = toBigIntId(input.placementId);
  const programId = toBigIntId(input.programId);
  const studentId = toBigIntId(input.studentId);
  const termId = input.termId === null ? null : toBigIntId(input.termId);

  const sectionId =
    input.sectionId === null ? null : toBigIntId(input.sectionId);

  if (
    placementId === null ||
    programId === null ||
    studentId === null ||
    (input.termId !== null && termId === null) ||
    (input.sectionId !== null && sectionId === null)
  ) {
    return null;
  }

  return {
    placementId,
    programId,
    studentId,
    sectionId,
    termId,
    yearLevel: input.yearLevel,
    includeFinal: input.includeFinal === true,
  };
};

const readInitialRequirementsClearanceFor = async (
  db: DatabaseClient,
  inputs: readonly InitialRequirementsClearanceInput[]
) => {
  const scopes = inputs.map(clearanceScope);
  const valid = scopes.filter((scope) => scope !== null);

  if (valid.length === 0) {
    return inputs.map(() => false);
  }

  const requirements = await db.orm.public.Requirement
    .where((x) => or(...valid.map((scope) => initialRequirementsWhereFor(scope)(x))))
    .select(
      "id",
      "stage",
      "submissionMode",
      "scopeProgramId",
      "scopeSectionId",
      "scopeTermId",
      "scopeYearLevel"
    )
    .all();

  if (requirements.length === 0) {
    return inputs.map(() => false);
  }

  const submissions = await db.orm.public.DocumentSubmission
    .where((x) =>
      or(
        ...valid.map(({ placementId, studentId }) =>
          and(x.placementId.eq(placementId), x.studentId.eq(studentId))
        )
      )
      && x.requirementId.in(requirements.map((row) => row.id))
    )
    .orderBy([(x) => x.createdAt.desc(), (x) => x.id.desc()])
    .select(
      "placementId",
      "studentId",
      "approvedVersionId",
      "physicalReceivedAt",
      "requirementId",
      "status"
    )
    .all();

  const latest = new Map<string, (typeof submissions)[number]>();

  for (const row of submissions) {
    const key = [row.placementId, row.studentId, row.requirementId].join("/");

    if (!latest.has(key)) {
      latest.set(key, row);
    }
  }

  return scopes.map((scope) => {
    if (scope === null) {
      return false;
    }

    const applicable = requirements.filter(
      (row) =>
        (scope.includeFinal || row.stage === "pre_deployment") &&
        (row.scopeProgramId === null ||
          row.scopeProgramId === scope.programId) &&
        (row.scopeSectionId === null ||
          row.scopeSectionId === scope.sectionId) &&
        (row.scopeTermId === null || row.scopeTermId === scope.termId) &&
        (row.scopeYearLevel === null || row.scopeYearLevel === scope.yearLevel)
    );

    return (
      applicable.length > 0 &&
      applicable.every((row) => {
        const submission = latest.get(
          [scope.placementId, scope.studentId, row.id].join("/")
        );

        return (
          submission !== undefined &&
          requirementSubmissionSatisfied(
            decode(clearanceRequirementRowSchema, row),
            decode(clearanceSubmissionRowSchema, submission)
          )
        );
      })
    );
  });
};

const resolvePlacement = async (
  tx: TransactionClient,
  input: { placementSlug: string; studentId: bigint }
) => {
  const placement = await tx.orm.public.Placement.where((x) => and(x.slug.eq(input.placementSlug), x.studentId.eq(input.studentId))).select('id', 'slug').first();

  if (placement === null) {
    throw requirementsNotFoundError("placement");
  }

  return decode(placementLookupRowSchema, placement);
};

const resolveRequirement = async (
  tx: TransactionClient,
  requirementSlug: string
) => {
  const requirement = await tx.orm.public.Requirement.where((x) => and(x.isCurrent.eq(true), x.slug.eq(requirementSlug), x.status.eq("active"))).select('allowedFileFormats', 'id', 'name', 'slug').first();

  if (requirement === null) {
    throw requirementsNotFoundError("requirement");
  }

  return decode(requirementLookupRowSchema, requirement);
};

const findLatestApplicableTemplate = async (
  tx: TransactionClient,
  requirementId: bigint
) => {
  const row = await tx.orm.public.RequirementTemplate.where((x) => and(x.file.some((r) => r.scanStatus.eq("clean")), x.requirementId.eq(requirementId))).select('id', 'versionNo').orderBy([(x) => x.versionNo.desc()]).first();

  return row === null ? null : decode(templateVersionRowSchema, row);
};

const pinnedTemplateFor = async (
  tx: TransactionClient,
  input: {
    existing: {
      requirementTemplateId: bigint | null;
      requirementTemplate: { id: bigint; versionNo: number } | null;
    } | null;
    requirementId: bigint;
  }
) => {
  if (
    input.existing?.requirementTemplate !== null &&
    input.existing?.requirementTemplate !== undefined
  ) {
    return input.existing.requirementTemplate;
  }

  const latest = await findLatestApplicableTemplate(tx, input.requirementId);

  return latest;
};

const findLatestSubmission = async (
  tx: TransactionClient,
  input: { placementId: bigint; requirementId: bigint; studentId: bigint }
) => {
  const row = await tx.orm.public.DocumentSubmission.where(input).with(submissionDetailSelect).orderBy([(x) => x.createdAt.desc(), (x) => x.id.desc()]).first();

  return row === null ? null : decode(submissionDetailRowSchema, row);
};

const saveDraftTx = async (
  tx: TransactionClient,
  input: SaveRequirementDraftRecordInput
) => {
  const actorId = requireActorId(input.actorId);

  const placement = await resolvePlacement(tx, {
    placementSlug: input.placementSlug,
    studentId: actorId,
  });

  const requirement = await resolveRequirement(tx, input.requirementSlug);

  const fileRow = await tx.orm.public.File.where((x) => x.slug.eq(input.fileSlug)).select('id', 'originalFilename', 'scanStatus', 'slug', 'uploadedById').first();

  if (fileRow === null) {
    throw requirementsValidationError("choose_your_uploaded_file_again");
  }

  const file = decode(draftFileRowSchema, fileRow);

  if (file.uploadedById !== actorId) {
    throw requirementsValidationError("choose_your_uploaded_file_again");
  }

  if (file.scanStatus === "infected") {
    throw requirementsValidationError("file_infected_scan");
  }

  const existing = await findLatestSubmission(tx, {
    placementId: placement.id,
    requirementId: requirement.id,
    studentId: actorId,
  });

  let submissionId: bigint;
  let submissionSlug: string;
  let previousStatus: string | null;
  let versionNo: number;

  const pinnedTemplate = await pinnedTemplateFor(tx, {
    existing,
    requirementId: requirement.id,
  });

  const pinnedTemplateId = pinnedTemplate?.id ?? null;

  const pinnedTemplateVersion = pinnedTemplate?.versionNo ?? null;

  if (existing === null) {
    const created = decode(
      idSlugRowSchema,
      await tx.orm.public.DocumentSubmission.select('id', 'slug').create({ createdAt: input.now, placementId: placement.id, requirementId: requirement.id, requirementTemplateId: pinnedTemplateId, slug: randomUUID(), status: "pending_submission", studentId: actorId, updatedAt: input.now })
    );

    submissionId = created.id;
    submissionSlug = created.slug;
    previousStatus = null;
    versionNo = 1;
  } else {
    if (existing.status === "superseded") {
      throw requirementsConflictError("requirement_superseded");
    }

    if (existing.status === "waived") {
      throw requirementsConflictError("requirement_waived");
    }

    if (
      existing.status !== "pending_submission" &&
      existing.status !== "needs_revision"
    ) {
      throw requirementsConflictError("draft_not_open");
    }

    submissionId = existing.id;
    submissionSlug = existing.slug;
    previousStatus = existing.status;
    versionNo = (existing.documentSubmissionVersions[0]?.versionNo ?? 0) + 1;

    await tx.orm.public.DocumentSubmissionVersion.where((x) => x.submissionId.eq(submissionId)).updateAndCount({ isCurrent: false });
    await tx.orm.public.DocumentSubmission.where((x) => x.id.eq(submissionId)).updateFirst({ requirementTemplateId: pinnedTemplateId, status: existing.status === "needs_revision"
            ? "needs_revision"
            : "pending_submission", updatedAt: input.now });
  }

  await tx.orm.public.DocumentSubmissionVersion.create({ createdAt: input.now, fileId: file.id, isCurrent: true, slug: randomUUID(), submissionId: submissionId, submissionNotes: input.notes, uploadedById: actorId, versionNo: versionNo });

  const auditEvents: AuditInput[] = [
    {
      action: "requirement.draft_save",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: {
        documentId: file.slug,
        fileName: file.originalFilename,
        previousStatus,
        requirementSlug: requirement.slug,
        requirementTemplateId: pinnedTemplateId?.toString() ?? null,
        templateVersionNo: pinnedTemplateVersion,
        versionNo,
      },
      outcome: "done",
      targetId: submissionSlug,
      targetType: "document_submission",
    },
  ];

  return {
    auditEvents,
    fileName: file.originalFilename,
    requirementTemplateId: pinnedTemplateId?.toString() ?? null,
    submissionSlug,
    templateVersionNo: pinnedTemplateVersion,
    versionNo,
  } satisfies SaveRequirementDraftRecordResult;
};

const submitRequirementTx = async (
  tx: TransactionClient,
  input: SubmitRequirementRecordInput
) => {
  const actorId = requireActorId(input.actorId);

  const placement = await resolvePlacement(tx, {
    placementSlug: input.placementSlug,
    studentId: actorId,
  });

  const requirement = await resolveRequirement(tx, input.requirementSlug);

  const existing = await findLatestSubmission(tx, {
    placementId: placement.id,
    requirementId: requirement.id,
    studentId: actorId,
  });

  if (existing === null) {
    throw requirementsValidationError("draft_file_required");
  }

  const [latestVersion] = existing.documentSubmissionVersions;

  if (latestVersion === undefined) {
    throw requirementsValidationError("draft_file_required");
  }

  if (existing.status === "superseded") {
    throw requirementsConflictError("requirement_superseded");
  }

  if (existing.status === "waived") {
    throw requirementsConflictError("requirement_waived");
  }

  if (
    existing.status !== "pending_submission" &&
    existing.status !== "needs_revision"
  ) {
    throw requirementsConflictError("submit_not_allowed");
  }

  if (
    existing.status === "needs_revision" &&
    existing.reviewedAt !== null &&
    latestVersion.createdAt.getTime() <= existing.reviewedAt.getTime()
  ) {
    throw requirementsValidationError("revision_file_required");
  }

  const profile = requirementFormatProfile(requirement.allowedFileFormats);

  const fileProblem = requirementFileProblemFacts({
    acceptedMimeTypes: profile.acceptedMimeTypes,
    allowedFormatsLabel: profile.allowedFormatsLabel,
    maxBytes: maxFileBytes,
    mimeType: latestVersion.file.mimeType,
    mode: "submit",
    scanStatus: latestVersion.file.scanStatus,
    sizeBytes: Number(latestVersion.file.sizeBytes),
  });

  if (fileProblem !== null) {
    throw requirementsValidationError(fileProblem.kind, {
      allowedFormatsLabel: fileProblem.allowedFormatsLabel,
      fileProblem: fileProblem.kind,
    });
  }

  const pinnedTemplate = await pinnedTemplateFor(tx, {
    existing,
    requirementId: requirement.id,
  });

  const pinnedTemplateId = pinnedTemplate?.id ?? null;

  const pinnedTemplateVersion = pinnedTemplate?.versionNo ?? null;

  const updated = await tx.orm.public.DocumentSubmission.where((x) => and(x.id.eq(existing.id), x.status.eq(existing.status))).updateAndCount({ requirementTemplateId: pinnedTemplateId, reviewFeedback: null, reviewedAt: null, reviewedById: null, status: "submitted", submittedAt: input.now, updatedAt: input.now });

  if (updated.count !== 1) {
    throw requirementsConflictError("requirement_already_submitted");
  }

  const auditEvents: AuditInput[] = [
    {
      action: "requirement.submit",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: {
        folder: false,
        previousFeedback: existing.reviewFeedback,
        previousStatus: existing.status,
        requirementSlug: requirement.slug,
        requirementTemplateId: pinnedTemplateId?.toString() ?? null,
        templateVersionNo: pinnedTemplateVersion,
        versionNo: latestVersion.versionNo,
      },
      outcome: "done",
      targetId: existing.slug,
      targetType: "document_submission",
    },
  ];

  return {
    auditEvents,
    fileName: latestVersion.file.originalFilename,
    requirementTemplateId: pinnedTemplateId?.toString() ?? null,
    submissionSlug: existing.slug,
    templateVersionNo: pinnedTemplateVersion,
    versionNo: latestVersion.versionNo,
  } satisfies SubmitRequirementRecordResult;
};

type LatestSubmissionRecord = NonNullable<
  Awaited<ReturnType<typeof findLatestSubmission>>
>;

const assertFolderItemStatus = (status: string, label: string) => {
  if (status === "pending_submission" || status === "needs_revision") {
    return;
  }

  if (status === "superseded") {
    throw requirementsConflictError("folder_item_superseded", { label });
  }

  if (status === "waived") {
    throw requirementsConflictError("folder_item_waived", { label });
  }

  if (
    status === "submitted" ||
    status === "under_review" ||
    status === "approved"
  ) {
    throw requirementsConflictError("folder_already_submitted");
  }

  throw requirementsValidationError("folder_draft_missing", { label });
};

const folderItemVersionFor = (
  existing: LatestSubmissionRecord,
  label: string
) => {
  const [latestVersion] = existing.documentSubmissionVersions;

  if (latestVersion === undefined) {
    throw requirementsValidationError("folder_file_missing", { label });
  }

  if (
    existing.status === "needs_revision" &&
    existing.reviewedAt !== null &&
    latestVersion.createdAt.getTime() <= existing.reviewedAt.getTime()
  ) {
    throw requirementsValidationError("folder_revision_file_missing", {
      label,
    });
  }

  return latestVersion;
};

const submitFolderItem = async (
  tx: TransactionClient,
  input: SubmitRequirementFolderRecordInput,
  actorId: bigint,
  placementId: bigint,
  item: SubmitRequirementFolderRecordInput["items"][number]
) => {
  const requirement = await resolveRequirement(tx, item.requirementSlug);

  const existing = await findLatestSubmission(tx, {
    placementId,
    requirementId: requirement.id,
    studentId: actorId,
  });

  if (existing === null) {
    throw requirementsValidationError("folder_draft_missing", {
      label: item.label,
    });
  }

  assertFolderItemStatus(existing.status, item.label);

  const latestVersion = folderItemVersionFor(existing, item.label);

  const profile = requirementFormatProfile(requirement.allowedFileFormats);

  const fileProblem = requirementFileProblemFacts({
    acceptedMimeTypes: profile.acceptedMimeTypes,
    allowedFormatsLabel: profile.allowedFormatsLabel,
    maxBytes: maxFileBytes,
    mimeType: latestVersion.file.mimeType,
    mode: "submit",
    scanStatus: latestVersion.file.scanStatus,
    sizeBytes: Number(latestVersion.file.sizeBytes),
  });

  if (fileProblem !== null) {
    throw requirementsValidationError("folder_item_file_problem", {
      allowedFormatsLabel: fileProblem.allowedFormatsLabel,
      fileProblem: fileProblem.kind,
      label: item.label,
    });
  }

  const pinnedTemplate = await pinnedTemplateFor(tx, {
    existing,
    requirementId: requirement.id,
  });

  const pinnedTemplateId = pinnedTemplate?.id ?? null;

  const pinnedTemplateVersion = pinnedTemplate?.versionNo ?? null;

  const updated = await tx.orm.public.DocumentSubmission.where((x) => and(x.id.eq(existing.id), x.status.eq(existing.status))).updateAndCount({ requirementTemplateId: pinnedTemplateId, reviewFeedback: null, reviewedAt: null, reviewedById: null, status: "submitted", submittedAt: input.now, updatedAt: input.now });

  if (updated.count !== 1) {
    throw requirementsConflictError("folder_already_submitted");
  }

  const auditEvent: AuditInput = {
    action: "requirement.submit",
    actorId: input.actorId,
    actorRole: input.actorRole,
    metadata: {
      folder: true,
      previousFeedback: existing.reviewFeedback,
      previousStatus: existing.status,
      requirementSlug: requirement.slug,
      requirementTemplateId: pinnedTemplateId?.toString() ?? null,
      templateVersionNo: pinnedTemplateVersion,
      versionNo: latestVersion.versionNo,
    },
    outcome: "done",
    targetId: existing.slug,
    targetType: "document_submission",
  };

  return {
    auditEvent,
    entry: {
      label: item.label,
      requirementSlug: requirement.slug,
      versionNo: latestVersion.versionNo,
    },
  };
};

const submitFolderTx = async (
  tx: TransactionClient,
  input: SubmitRequirementFolderRecordInput
) => {
  const actorId = requireActorId(input.actorId);

  const placement = await resolvePlacement(tx, {
    placementSlug: input.placementSlug,
    studentId: actorId,
  });

  let chain: Promise<SubmitRequirementFolderRecordResult> = Promise.resolve({
    auditEvents: [],
    submitted: [],
  });

  for (const item of input.items) {
    chain = chain.then(async (result) => {
      const { auditEvent, entry } = await submitFolderItem(
        tx,
        input,
        actorId,
        placement.id,
        item
      );

      return {
        auditEvents: [...result.auditEvents, auditEvent],
        submitted: [...result.submitted, entry],
      };
    });
  }

  return await chain;
};

const removeDraftTx = async (
  tx: TransactionClient,
  input: RemoveRequirementDraftRecordInput
) => {
  const actorId = requireActorId(input.actorId);

  const placement = await resolvePlacement(tx, {
    placementSlug: input.placementSlug,
    studentId: actorId,
  });

  const requirement = await resolveRequirement(tx, input.requirementSlug);

  const existing = await findLatestSubmission(tx, {
    placementId: placement.id,
    requirementId: requirement.id,
    studentId: actorId,
  });

  if (existing === null) {
    throw requirementsConflictError("no_draft");
  }

  if (existing.status === "superseded") {
    throw requirementsConflictError("requirement_superseded");
  }

  if (existing.status === "waived") {
    throw requirementsConflictError("requirement_waived");
  }

  const [latestVersion] = existing.documentSubmissionVersions;

  if (
    existing.status === "pending_submission" &&
    existing.submittedAt === null
  ) {
    const fileName = latestVersion?.file.originalFilename ?? "draft file";

    await tx.orm.public.DocumentSubmissionVersion.where((x) => x.submissionId.eq(existing.id)).deleteAndCount();
    await tx.orm.public.DocumentSubmission.where((x) => x.id.eq(existing.id)).deleteFirst();

    const auditEvents: AuditInput[] = [
      {
        action: "requirement.draft_remove",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: {
          mode: "submission",
          fileName,
          requirementSlug: requirement.slug,
        },
        outcome: "done",
        targetId: existing.slug,
        targetType: "document_submission",
      },
    ];

    return {
      auditEvents,
      fileName,
      mode: "submission",
      requirementSlug: requirement.slug,
    } satisfies RemoveRequirementDraftRecordResult;
  }

  if (existing.status === "needs_revision") {
    const isReplacement =
      latestVersion !== undefined &&
      existing.documentSubmissionVersions.length > 1 &&
      (existing.reviewedAt === null ||
        latestVersion.createdAt.getTime() > existing.reviewedAt.getTime());

    if (!isReplacement || latestVersion === undefined) {
      throw requirementsConflictError("revision_file_only_removable");
    }

    await tx.orm.public.DocumentSubmissionVersion.where((x) => x.id.eq(latestVersion.id)).deleteFirst();

    const [, previous] = existing.documentSubmissionVersions;

    if (previous !== undefined) {
      await tx.orm.public.DocumentSubmissionVersion.where((x) => x.id.eq(previous.id)).updateFirst({ isCurrent: true });
    }

    await tx.orm.public.DocumentSubmission.where((x) => x.id.eq(existing.id)).updateFirst({ updatedAt: input.now });

    const auditEvents: AuditInput[] = [
      {
        action: "requirement.draft_remove",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: {
          mode: "version",
          fileName: latestVersion.file.originalFilename,
          requirementSlug: requirement.slug,
          versionNo: latestVersion.versionNo,
        },
        outcome: "done",
        targetId: existing.slug,
        targetType: "document_submission",
      },
    ];

    return {
      auditEvents,
      fileName: latestVersion.file.originalFilename,
      mode: "version",
      requirementSlug: requirement.slug,
    } satisfies RemoveRequirementDraftRecordResult;
  }

  throw requirementsConflictError("remove_not_allowed");
};

const discardUploadTx = async (
  tx: TransactionClient,
  input: DiscardUploadRecordInput
) => {
  const actorId = requireActorId(input.actorId);

  const fileRow = await tx.orm.public.File.where((x) => x.slug.eq(input.fileSlug)).select('id', 'uploadedById').first();

  if (fileRow === null) {
    return { removed: false };
  }

  const file = decode(discardFileRowSchema, fileRow);

  if (file.uploadedById !== actorId) {
    throw requirementsForbiddenError("discard_file_not_owned");
  }

  const deleted = await tx.orm.public.File.where((x) => and(x.id.eq(file.id), x.accountCorrectionRequests.none((r) => true), x.announcementFiles.none((r) => true), x.applications.none((r) => true), x.companies.none((r) => true), x.companyChangeRequests.none((r) => true), x.companyDocuments.none((r) => true), x.documentSubmissionVersions.none((r) => true), x.employerClaims.none((r) => true), x.externalPlacementRequests.none((r) => true), x.requirementTemplates.none((r) => true), x.studentProfiles.none((r) => true), x.threadMessageFiles.none((r) => true), x.timeRecords.none((r) => true), x.weeklyReports.none((r) => true))).deleteAndCount();

  return { removed: deleted.count === 1 };
};

const findRequirementTemplateFile = async (
  db: DatabaseClient,
  input: { requirementSlug: string; versionNo: number }
) => {
  const requirementRow = await db.orm.public.Requirement.where((x) => and(x.isCurrent.eq(true), x.slug.eq(input.requirementSlug), x.status.eq("active"))).select('id', 'name', 'slug').first();

  if (requirementRow === null) {
    return null;
  }

  const requirement = decode(templateRequirementRowSchema, requirementRow);

  const templateRow = await db.orm.public.RequirementTemplate.where((x) => and(x.requirementId.eq(requirement.id), x.versionNo.eq(input.versionNo))).select('versionNo').include('file', (r) => r.select('originalFilename', 'scanStatus', 'storageKey')).first();

  if (templateRow === null) {
    return null;
  }

  const template = decode(templateFileRowSchema, templateRow);

  return {
    fileName: template.file.originalFilename,
    requirementName: requirement.name,
    requirementSlug: requirement.slug,
    scanStatus: template.file.scanStatus,
    storageKey: template.file.storageKey,
    versionNo: template.versionNo,
  };
};

const readUploadFile = async (
  db: DatabaseClient,
  input: { fileSlug: string }
) => {
  const fileRow = await db.orm.public.File.where((x) => x.slug.eq(input.fileSlug)).select('id', 'mimeType', 'originalFilename', 'scanStatus', 'sizeBytes', 'slug', 'uploadedById').first();

  if (fileRow === null) {
    return null;
  }

  const file = decode(uploadFileRowSchema, fileRow);

  return {
    fileName: file.originalFilename,
    id: String(file.id),
    mimeType: file.mimeType,
    scanStatus: file.scanStatus,
    sizeBytes: Number(file.sizeBytes),
    slug: file.slug,
    uploadedById: String(file.uploadedById),
  };
};

const requireBigInt = (value: string) => {
  const parsed = toBigIntId(value);

  if (parsed === null) {
    throw requirementsValidationError("student_record_missing");
  }

  return parsed;
};

const folderFileSelect = (q: Database["orm"]["public"]["File"]) => q.select('id', 'originalFilename', 'scanStatus', 'sizeBytes', 'slug', 'uploadedById');

const resolveFolderFile = async (client: TransactionClient, slug: string) => {
  const file = await client.orm.public.File.where((x) => x.slug.eq(slug)).with(folderFileSelect).first();

  if (file === null) {
    throw requirementsValidationError("folder_file_choose_again");
  }

  return decode(folderFileRowSchema, file);
};

const requireOwnedCleanFile = async (
  client: TransactionClient,
  input: { slug: string; uploaderId: bigint }
) => {
  const file = await resolveFolderFile(client, input.slug);

  if (file.uploadedById !== input.uploaderId) {
    throw requirementsValidationError("folder_file_not_owned");
  }

  if (file.scanStatus !== "clean") {
    throw requirementsConflictError("file_not_ready");
  }

  return file;
};

const folderPlacementSelect = (q: Database["orm"]["public"]["Placement"]) => q.select('id', 'programId', 'sectionId', 'slug').include('enrollment', (r) => r.select('termId'));

const folderSubmissionSelect = (q: Database["orm"]["public"]["DocumentSubmission"]) => q.select('id', 'slug', 'status', 'submittedAt', 'updatedAt').include('documentSubmissionVersions', (r) => r.select('createdAt', 'id', 'submissionNotes', 'versionNo').include('file', (r) => r.select('originalFilename', 'sizeBytes', 'slug')).orderBy([(x) => x.versionNo.asc()]));

type FolderSubmissionRecord = CollectionRowOf<
  ReturnType<typeof folderSubmissionSelect>
>;

type FolderVersionRecord =
  FolderSubmissionRecord["documentSubmissionVersions"][number];

const paramsOf = (notes: string | null) => new URLSearchParams(notes ?? "");

const revisionOfNotes = (notes: string | null) => {
  const parsed = Number(paramsOf(notes).get("revision"));

  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
};

const kindOf = (value: string | null) => {
  if (value === null) {
    return null;
  }

  return clearanceEvidenceKinds.find((kind) => kind === value) ?? null;
};

const evidenceOf: (versions: FolderVersionRecord[]) => FolderDraftFileRow[] = (
  versions
) =>
  versions.flatMap((version, index) => {
    const kind: ClearanceEvidenceKind | undefined =
      kindOf(paramsOf(version.submissionNotes).get("kind")) ??
      clearanceEvidenceKinds[index];

    if (kind === undefined) {
      return [];
    }

    return [
      {
        documentId: version.file.slug,
        fileName: version.file.originalFilename,
        kind,
        sizeBytes: Number(version.file.sizeBytes),
      },
    ];
  });

const revisionGroupsOf = (versions: FolderVersionRecord[]) => {
  const groups = new Map<number, FolderVersionRecord[]>();

  for (const version of versions) {
    const revision = revisionOfNotes(version.submissionNotes);
    const group = groups.get(revision) ?? [];

    group.push(version);
    groups.set(revision, group);
  }

  return [...groups.entries()]
    .toSorted((left, right) => left[0] - right[0])
    .map(([revision, group]) => ({ group, revision }));
};

const notesFor = (input: {
  kind?: ClearanceEvidenceKind | undefined;
  outsideCompanyAddress?: string | null;
  outsideCompanyName?: string | null;
  revision: number;
  route?: string | null;
}) => {
  const params = new URLSearchParams();

  if (input.kind !== undefined) {
    params.set("kind", input.kind);
  }

  params.set("revision", String(input.revision));

  if (input.route !== undefined && input.route !== null) {
    params.set("route", input.route);
  }

  if (
    input.outsideCompanyName !== undefined &&
    input.outsideCompanyName !== null
  ) {
    params.set("outsideName", input.outsideCompanyName);
  }

  if (
    input.outsideCompanyAddress !== undefined &&
    input.outsideCompanyAddress !== null
  ) {
    params.set("outsideAddress", input.outsideCompanyAddress);
  }

  return params.toString();
};

const appendVersions = async (
  client: TransactionClient,
  input: {
    files: { fileId: bigint; kind?: ClearanceEvidenceKind }[];
    notes: Omit<Parameters<typeof notesFor>[0], "kind">;
    submissionId: bigint;
    uploadedById: bigint;
  }
) => {
  const latest = await client.orm.public.DocumentSubmissionVersion.where((x) => x.submissionId.eq(input.submissionId)).select('versionNo').orderBy([(x) => x.versionNo.desc()]).first();

  await client.orm.public.DocumentSubmissionVersion.where((x) => x.submissionId.eq(input.submissionId)).updateAndCount({ isCurrent: false });

  const baseVersion =
    latest === null ? 0 : decode(versionNoRowSchema, latest).versionNo;

  await Promise.all(
    input.files.map(
      async (file, index) =>
        await client.orm.public.DocumentSubmissionVersion.create({ fileId: file.fileId, slug: randomUUID(), submissionId: input.submissionId, submissionNotes: notesFor({ ...input.notes, kind: file.kind }), uploadedById: input.uploadedById, versionNo: baseVersion + index + 1 })
    )
  );
};

const ensureRequirement = async (
  client: TransactionClient,
  input: {
    createdById: bigint;
    name: string;
    placement: { programId: bigint; sectionId: bigint | null };
    slug: string;
    stage: "completion" | "pre_deployment";
    termId: bigint | null;
  }
) => {
  const existing = await client.orm.public.Requirement.where((x) => x.slug.eq(input.slug)).select('id').first();

  if (existing !== null) {
    return decode(idRowSchema, existing);
  }

  const created = await client.orm.public.Requirement
    .select("id")
    .create({
      createdById: input.createdById,
      name: input.name,
      slug: input.slug,
      stage: input.stage,
      scopeProgramId: input.placement.programId,
      scopeSectionId: input.placement.sectionId,
      scopeTermId: input.termId,
    });

  return decode(idRowSchema, created);
};

const clearanceRequirementSlug = (placementSlug: string) =>
  `clearance-folder-${placementSlug}`;

const findFolderSubmissionFor = async (
  client: TransactionClient,
  input: { placementId: bigint; requirementSlug: string }
) => {
  const record = await client.orm.public.DocumentSubmission.where((x) => and(x.placementId.eq(input.placementId), x.requirement.some((r) => r.slug.eq(input.requirementSlug)))).with(folderSubmissionSelect).orderBy([(x) => x.createdAt.desc()]).first();

  return record === null ? null : decode(folderSubmissionRowSchema, record);
};

const readFolderSubmission = async (
  client: TransactionClient,
  slug: string
) => {
  const record = await client.orm.public.DocumentSubmission.where((x) => x.slug.eq(slug)).with(folderSubmissionSelect).first();

  if (record === null) {
    throw requirementsNotFoundError("submission");
  }

  return decode(folderSubmissionRowSchema, record);
};

const folderDraftsFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const placementRow = await client.orm.public.Placement.where((x) => and(x.status.in([...ongoingStatuses]), x.studentId.eq(studentId))).with(folderPlacementSelect).orderBy([(x) => x.confirmedAt.desc()]).first();

  if (placementRow === null) {
    return null;
  }

  const placement = decode(folderPlacementRowSchema, placementRow);

  const submission = await findFolderSubmissionFor(client, {
    placementId: placement.id,
    requirementSlug: clearanceRequirementSlug(placement.slug),
  });

  return { placement, submission };
};

const draftRowOf = (recordInput: FolderSubmissionRecord) =>
  Result.map(