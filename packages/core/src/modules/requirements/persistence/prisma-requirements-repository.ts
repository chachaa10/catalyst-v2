import { randomUUID } from "node:crypto";

import type {
  DocumentSubmissionStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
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
  const ors: Prisma.AdviserAssignmentWhereInput[] = [];

  if (input.termId !== null) {
    ors.push({
      programId: input.programId,
      sectionId: null,
      termId: input.termId,
    });
  }

  if (input.sectionId !== null) {
    ors.push({
      AND: [
        {
          OR: [
            { programId: input.programId },
            {
              AND: [
                { programId: null },
                { section: { is: { programId: input.programId } } },
              ],
            },
          ],
        },
        { sectionId: input.sectionId },
        ...(input.termId === null ? [] : [{ termId: input.termId }]),
      ],
    });
  }

  if (ors.length === 0) {
    return false;
  }

  const assignment = await client.adviserAssignment.findFirst({
    select: { id: true },
    where: {
      adviserId: input.actorId,
      OR: ors,
      revokedAt: null,
      status: "active",
    },
  });

  return assignment !== null;
};

const placementTermIdOf = (row: {
  enrollment: { termId: bigint } | null;
  section: { termId: bigint } | null;
}) => row.enrollment?.termId ?? row.section?.termId ?? null;

const enrollmentSelect = {
  id: true,
  programId: true,
  sectionId: true,
  termId: true,
  yearLevel: true,
  program: { select: { abbreviation: true } },
  section: { select: { generatedName: true } },
  term: { select: { name: true } },
} as const;

const placementSelect = {
  carryOverMinutes: true,
  company: { select: { registeredName: true } },
  enrollment: { select: enrollmentSelect },
  id: true,
  pefThresholdHoursSnapshot: true,
  requiredHoursSnapshot: true,
  slug: true,
  status: true,
} as const;

const requirementSelect = {
  allowedFileFormats: true,
  deadline: true,
  documentSubmissions: {
    orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
    select: {
      approvedVersionId: true,
      createdAt: true,
      documentSubmissionVersions: {
        orderBy: { versionNo: "asc" as const },
        select: {
          createdAt: true,
          file: {
            select: {
              originalFilename: true,
              sizeBytes: true,
              slug: true,
            },
          },
          id: true,
          isCurrent: true,
          submissionNotes: true,
          versionNo: true,
        },
      },
      id: true,
      physicalReceivedAt: true,
      physicalReceivedNote: true,
      physicalReceivedBy: { select: { name: true } },
      requirementTemplate: { select: { versionNo: true } },
      requirementTemplateId: true,
      reviewFeedback: true,
      reviewedAt: true,
      reviewedBy: { select: { name: true } },
      slug: true,
      status: true,
      submittedAt: true,
    },
  },
  id: true,
  instructions: true,
  isRequired: true,
  name: true,
  requirementTemplates: {
    orderBy: { versionNo: "asc" as const },
    select: {
      createdAt: true,
      file: {
        select: {
          originalFilename: true,
          scanStatus: true,
          sizeBytes: true,
          slug: true,
        },
      },
      id: true,
      variant: true,
      versionNo: true,
    },
  },
  scopeProgram: { select: { abbreviation: true, name: true } },
  scopeProgramId: true,
  scopeSection: { select: { generatedName: true } },
  scopeSectionId: true,
  scopeTerm: { select: { code: true, name: true } },
  scopeTermId: true,
  scopeYearLevel: true,
  slug: true,
  stage: true,
  submissionMode: true,
} as const;

const submissionDetailSelect = {
  approvedVersionId: true,
  physicalReceivedAt: true,
  physicalReceivedById: true,
  physicalReceivedNote: true,
  requirementTemplate: { select: { id: true, versionNo: true } },
  requirementTemplateId: true,
  documentSubmissionVersions: {
    orderBy: { versionNo: "desc" as const },
    select: {
      createdAt: true,
      file: {
        select: {
          mimeType: true,
          originalFilename: true,
          scanStatus: true,
          sizeBytes: true,
          slug: true,
        },
      },
      id: true,
      isCurrent: true,
      versionNo: true,
    },
  },
  id: true,
  reviewFeedback: true,
  reviewedAt: true,
  slug: true,
  status: true,
  submittedAt: true,
} as const;

const findLatestEnrollment = async (db: DatabaseClient, studentId: bigint) => {
  const row =
    (await db.enrollment.findFirst({
      orderBy: [{ enrolledAt: "desc" }, { id: "desc" }],
      select: enrollmentSelect,
      where: { status: "enrolled", studentId },
    })) ??
    (await db.enrollment.findFirst({
      orderBy: [{ enrolledAt: "desc" }, { id: "desc" }],
      select: enrollmentSelect,
      where: { studentId },
    }));

  return row === null ? null : decode(enrollmentRecordSchema, row);
};

const findCurrentPlacement = async (db: DatabaseClient, studentId: bigint) => {
  const row =
    (await db.placement.findFirst({
      orderBy: { confirmedAt: "desc" },
      select: placementSelect,
      where: { status: { in: [...ongoingStatuses] }, studentId },
    })) ??
    (await db.placement.findFirst({
      orderBy: { confirmedAt: "desc" },
      select: placementSelect,
      where: { status: { in: [...terminalStatuses] }, studentId },
    }));

  return row === null ? null : decode(placementRecordSchema, row);
};

const requirementsWhereFor = (enrollment: {
  programId: bigint;
  sectionId: bigint | null;
  termId: bigint;
  yearLevel: number;
}) => {
  const where: Prisma.RequirementWhereInput = {
    AND: [
      { isCurrent: true, status: "active" },
      {
        NOT: {
          OR: internalRequirementPrefixes.map((prefix) => ({
            slug: { startsWith: prefix },
          })),
        },
      },
      { OR: [{ scopeTermId: null }, { scopeTermId: enrollment.termId }] },
      {
        OR: [
          { scopeProgramId: null },
          { scopeProgramId: enrollment.programId },
        ],
      },
      {
        OR: [
          { scopeYearLevel: null },
          { scopeYearLevel: enrollment.yearLevel },
        ],
      },
      enrollment.sectionId === null
        ? { scopeSectionId: null }
        : {
            OR: [
              { scopeSectionId: null },
              { scopeSectionId: enrollment.sectionId },
            ],
          },
    ],
  };

  return where;
};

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
          await db.timeRecord.aggregate({
            _sum: { renderedMinutes: true },
            where: { placementId: placement.id, status: "approved" },
          })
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

  const records = await db.requirement.findMany({
    orderBy: { id: "asc" },
    select: {
      ...requirementSelect,
      documentSubmissions: {
        orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
        select: requirementSelect.documentSubmissions.select,
        where: {
          placementId: placement?.id ?? BigInt(-1),
          studentId,
        },
      },
    },
    where: requirementsWhereFor(enrollmentRecord),
  });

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
}) =>
  ({
    AND: [
      {
        isCurrent: true,
        isRequired: true,
        stage: input.includeFinal
          ? { in: ["pre_deployment", "during", "completion"] }
          : "pre_deployment",
        status: "active",
      },
      {
        NOT: {
          OR: internalRequirementPrefixes.map((prefix) => ({
            slug: { startsWith: prefix },
          })),
        },
      },
      input.termId === null
        ? { scopeTermId: null }
        : { OR: [{ scopeTermId: null }, { scopeTermId: input.termId }] },
      { OR: [{ scopeProgramId: null }, { scopeProgramId: input.programId }] },
      input.yearLevel === null
        ? { scopeYearLevel: null }
        : {
            OR: [{ scopeYearLevel: null }, { scopeYearLevel: input.yearLevel }],
          },
      input.sectionId === null
        ? { scopeSectionId: null }
        : {
            OR: [{ scopeSectionId: null }, { scopeSectionId: input.sectionId }],
          },
    ],
  }) satisfies Prisma.RequirementWhereInput;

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

  const requirements = await db.requirement.findMany({
    select: {
      id: true,
      stage: true,
      submissionMode: true,
      scopeProgramId: true,
      scopeSectionId: true,
      scopeTermId: true,
      scopeYearLevel: true,
    },
    where: { OR: valid.map(initialRequirementsWhereFor) },
  });

  if (requirements.length === 0) {
    return inputs.map(() => false);
  }

  const submissions = await db.documentSubmission.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      placementId: true,
      studentId: true,
      approvedVersionId: true,
      physicalReceivedAt: true,
      requirementId: true,
      status: true,
    },
    where: {
      OR: valid.map(({ placementId, studentId }) => ({
        placementId,
        studentId,
      })),
      requirementId: { in: requirements.map((row) => row.id) },
    },
  });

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
  const placement = await tx.placement.findFirst({
    select: { id: true, slug: true },
    where: { slug: input.placementSlug, studentId: input.studentId },
  });

  if (placement === null) {
    throw requirementsNotFoundError("placement");
  }

  return decode(placementLookupRowSchema, placement);
};

const resolveRequirement = async (
  tx: TransactionClient,
  requirementSlug: string
) => {
  const requirement = await tx.requirement.findFirst({
    select: {
      allowedFileFormats: true,
      id: true,
      name: true,
      slug: true,
    },
    where: { isCurrent: true, slug: requirementSlug, status: "active" },
  });

  if (requirement === null) {
    throw requirementsNotFoundError("requirement");
  }

  return decode(requirementLookupRowSchema, requirement);
};

const findLatestApplicableTemplate = async (
  tx: TransactionClient,
  requirementId: bigint
) => {
  const row = await tx.requirementTemplate.findFirst({
    orderBy: { versionNo: "desc" },
    select: { id: true, versionNo: true },
    where: { file: { scanStatus: "clean" }, requirementId },
  });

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
  const row = await tx.documentSubmission.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: submissionDetailSelect,
    where: input,
  });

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

  const fileRow = await tx.file.findUnique({
    select: {
      id: true,
      originalFilename: true,
      scanStatus: true,
      slug: true,
      uploadedById: true,
    },
    where: { slug: input.fileSlug },
  });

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
      await tx.documentSubmission.create({
        data: {
          createdAt: input.now,
          placementId: placement.id,
          requirementId: requirement.id,
          requirementTemplateId: pinnedTemplateId,
          slug: randomUUID(),
          status: "pending_submission",
          studentId: actorId,
          updatedAt: input.now,
        },
        select: { id: true, slug: true },
      })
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

    await tx.documentSubmissionVersion.updateMany({
      data: { isCurrent: false },
      where: { submissionId },
    });
    await tx.documentSubmission.update({
      data: {
        requirementTemplateId: pinnedTemplateId,
        status:
          existing.status === "needs_revision"
            ? "needs_revision"
            : "pending_submission",
        updatedAt: input.now,
      },
      where: { id: submissionId },
    });
  }

  await tx.documentSubmissionVersion.create({
    data: {
      createdAt: input.now,
      fileId: file.id,
      isCurrent: true,
      slug: randomUUID(),
      submissionId,
      submissionNotes: input.notes,
      uploadedById: actorId,
      versionNo,
    },
  });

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

  const updated = await tx.documentSubmission.updateMany({
    data: {
      requirementTemplateId: pinnedTemplateId,
      reviewFeedback: null,
      reviewedAt: null,
      reviewedById: null,
      status: "submitted",
      submittedAt: input.now,
      updatedAt: input.now,
    },
    where: { id: existing.id, status: existing.status },
  });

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

  const updated = await tx.documentSubmission.updateMany({
    data: {
      requirementTemplateId: pinnedTemplateId,
      reviewFeedback: null,
      reviewedAt: null,
      reviewedById: null,
      status: "submitted",
      submittedAt: input.now,
      updatedAt: input.now,
    },
    where: { id: existing.id, status: existing.status },
  });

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

    await tx.documentSubmissionVersion.deleteMany({
      where: { submissionId: existing.id },
    });
    await tx.documentSubmission.delete({ where: { id: existing.id } });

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

    await tx.documentSubmissionVersion.delete({
      where: { id: latestVersion.id },
    });

    const [, previous] = existing.documentSubmissionVersions;

    if (previous !== undefined) {
      await tx.documentSubmissionVersion.update({
        data: { isCurrent: true },
        where: { id: previous.id },
      });
    }

    await tx.documentSubmission.update({
      data: { updatedAt: input.now },
      where: { id: existing.id },
    });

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

  const fileRow = await tx.file.findUnique({
    select: { id: true, uploadedById: true },
    where: { slug: input.fileSlug },
  });

  if (fileRow === null) {
    return { removed: false };
  }

  const file = decode(discardFileRowSchema, fileRow);

  if (file.uploadedById !== actorId) {
    throw requirementsForbiddenError("discard_file_not_owned");
  }

  const deleted = await tx.file.deleteMany({
    where: {
      id: file.id,
      accountCorrectionRequests: { none: {} },
      announcementFiles: { none: {} },
      applications: { none: {} },
      companies: { none: {} },
      companyChangeRequests: { none: {} },
      companyDocuments: { none: {} },
      documentSubmissionVersions: { none: {} },
      employerClaims: { none: {} },
      externalPlacementRequests: { none: {} },
      requirementTemplates: { none: {} },
      studentProfiles: { none: {} },
      threadMessageFiles: { none: {} },
      timeRecords: { none: {} },
      weeklyReports: { none: {} },
    },
  });

  return { removed: deleted.count === 1 };
};

const findRequirementTemplateFile = async (
  db: DatabaseClient,
  input: { requirementSlug: string; versionNo: number }
) => {
  const requirementRow = await db.requirement.findFirst({
    select: { id: true, name: true, slug: true },
    where: { isCurrent: true, slug: input.requirementSlug, status: "active" },
  });

  if (requirementRow === null) {
    return null;
  }

  const requirement = decode(templateRequirementRowSchema, requirementRow);

  const templateRow = await db.requirementTemplate.findFirst({
    select: {
      file: {
        select: {
          originalFilename: true,
          scanStatus: true,
          storageKey: true,
        },
      },
      versionNo: true,
    },
    where: { requirementId: requirement.id, versionNo: input.versionNo },
  });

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
  const fileRow = await db.file.findUnique({
    select: {
      id: true,
      mimeType: true,
      originalFilename: true,
      scanStatus: true,
      sizeBytes: true,
      slug: true,
      uploadedById: true,
    },
    where: { slug: input.fileSlug },
  });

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

const folderFileSelect = {
  id: true,
  originalFilename: true,
  scanStatus: true,
  sizeBytes: true,
  slug: true,
  uploadedById: true,
} as const;

const resolveFolderFile = async (client: TransactionClient, slug: string) => {
  const file = await client.file.findUnique({
    select: folderFileSelect,
    where: { slug },
  });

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

const folderPlacementSelect = {
  enrollment: { select: { termId: true } },
  id: true,
  programId: true,
  sectionId: true,
  slug: true,
} as const;

const folderSubmissionSelect = {
  documentSubmissionVersions: {
    orderBy: { versionNo: "asc" as const },
    select: {
      createdAt: true,
      file: {
        select: {
          originalFilename: true,
          sizeBytes: true,
          slug: true,
        },
      },
      id: true,
      submissionNotes: true,
      versionNo: true,
    },
  },
  id: true,
  slug: true,
  status: true,
  submittedAt: true,
  updatedAt: true,
} as const;

type FolderSubmissionRecord = Prisma.DocumentSubmissionGetPayload<{
  select: typeof folderSubmissionSelect;
}>;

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
  const latest = await client.documentSubmissionVersion.findFirst({
    orderBy: { versionNo: "desc" },
    select: { versionNo: true },
    where: { submissionId: input.submissionId },
  });

  await client.documentSubmissionVersion.updateMany({
    data: { isCurrent: false },
    where: { submissionId: input.submissionId },
  });

  const baseVersion =
    latest === null ? 0 : decode(versionNoRowSchema, latest).versionNo;

  await Promise.all(
    input.files.map(
      async (file, index) =>
        await client.documentSubmissionVersion.create({
          data: {
            fileId: file.fileId,
            slug: randomUUID(),
            submissionId: input.submissionId,
            submissionNotes: notesFor({ ...input.notes, kind: file.kind }),
            uploadedById: input.uploadedById,
            versionNo: baseVersion + index + 1,
          },
        })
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
  const existing = await client.requirement.findUnique({
    select: { id: true },
    where: { slug: input.slug },
  });

  if (existing !== null) {
    return decode(idRowSchema, existing);
  }

  const scope: Prisma.RequirementCreateInput = {
    createdBy: { connect: { id: input.createdById } },
    name: input.name,
    slug: input.slug,
    stage: input.stage,
  };

  if (input.termId !== null) {
    scope.scopeTerm = { connect: { id: input.termId } };
  }

  scope.scopeProgram = { connect: { id: input.placement.programId } };

  if (input.placement.sectionId !== null) {
    scope.scopeSection = { connect: { id: input.placement.sectionId } };
  }

  const created = await client.requirement.create({
    data: scope,
    select: { id: true },
  });

  return decode(idRowSchema, created);
};

const clearanceRequirementSlug = (placementSlug: string) =>
  `clearance-folder-${placementSlug}`;

const findFolderSubmissionFor = async (
  client: TransactionClient,
  input: { placementId: bigint; requirementSlug: string }
) => {
  const record = await client.documentSubmission.findFirst({
    orderBy: { createdAt: "desc" },
    select: folderSubmissionSelect,
    where: {
      placementId: input.placementId,
      requirement: { slug: input.requirementSlug },
    },
  });

  return record === null ? null : decode(folderSubmissionRowSchema, record);
};

const readFolderSubmission = async (
  client: TransactionClient,
  slug: string
) => {
  const record = await client.documentSubmission.findUnique({
    select: folderSubmissionSelect,
    where: { slug },
  });

  if (record === null) {
    throw requirementsNotFoundError("submission");
  }

  return decode(folderSubmissionRowSchema, record);
};

const folderDraftsFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const placementRow = await client.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: folderPlacementSelect,
    where: { status: { in: [...ongoingStatuses] }, studentId },
  });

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
    decodeRowResult(folderSubmissionRowSchema, recordInput),
    (record) => {
      const groups = revisionGroupsOf(record.documentSubmissionVersions);
      const latest = groups.at(-1);
      const [first] = latest?.group ?? [];
      const params = paramsOf(first?.submissionNotes ?? null);
      const routeValue = params.get("route");

      const row: FolderDraftRow = {
        files: latest === undefined ? [] : evidenceOf(latest.group),
        outsideCompanyAddress: params.get("outsideAddress"),
        outsideCompanyName: params.get("outsideName"),
        route:
          routeValue === "portal" || routeValue === "outside"
            ? routeValue
            : null,
        savedAt: record.updatedAt.toISOString(),
      };

      return row;
    }
  );

const isEmptyDraft = (row: FolderDraftRow) =>
  row.route === null &&
  row.outsideCompanyName === null &&
  row.outsideCompanyAddress === null &&
  row.files.length === 0;

type FolderDraftSaveInput = Parameters<
  RequirementsRepositoryContract["saveFolderDraft"]
>[0];

const saveFolderDraftTx = async (
  tx: TransactionClient,
  input: FolderDraftSaveInput
) => {
  const studentId = requireBigInt(input.actorId);

  const slots = [
    {
      fileKey: "companyAcceptance" as const,
      kind: "company_acceptance" as const,
    },
    {
      fileKey: "memorandum" as const,
      kind: "memorandum_of_agreement" as const,
    },
    {
      fileKey: "statementOfCoResponsibility" as const,
      kind: "statement_of_co_responsibility" as const,
    },
  ];

  const files = await Promise.all(
    slots.flatMap((slot) => {
      const slug = input.files[slot.fileKey];

      if (slug === null) {
        return [];
      }

      return [
        requireOwnedCleanFile(tx, { slug, uploaderId: studentId }).then(
          (file) => ({ file, kind: slot.kind })
        ),
      ];
    })
  );

  const found = await folderDraftsFor(tx, studentId);

  if (found === null) {
    throw requirementsConflictError("folder_placement_missing");
  }

  const requirement = await ensureRequirement(tx, {
    createdById: studentId,
    name: "Clearance folder",
    placement: found.placement,
    slug: clearanceRequirementSlug(found.placement.slug),
    stage: "pre_deployment",
    termId: found.placement.enrollment?.termId ?? null,
  });

  let { submission } = found;

  if (
    submission !== null &&
    (submission.status === "approved" ||
      submission.status === "submitted" ||
      submission.status === "under_review")
  ) {
    throw requirementsConflictError("folder_awaiting_check");
  }

  submission ??= decode(
    folderSubmissionRowSchema,
    await tx.documentSubmission.create({
      data: {
        placementId: found.placement.id,
        requirementId: requirement.id,
        slug: randomUUID(),
        status: "pending_submission",
        studentId,
      },
      select: folderSubmissionSelect,
    })
  );

  const groups = revisionGroupsOf(submission.documentSubmissionVersions);

  const maxRevision = groups.at(-1)?.revision ?? 0;

  const isDraftOnly = submission.status === "pending_submission";
  const revision = isDraftOnly ? Math.max(1, maxRevision) : maxRevision + 1;

  if (isDraftOnly) {
    const staleIds = submission.documentSubmissionVersions
      .filter(
        (version) => revisionOfNotes(version.submissionNotes) === revision
      )
      .map((version) => version.id);

    if (staleIds.length > 0) {
      await tx.documentSubmissionVersion.deleteMany({
        where: { id: { in: staleIds } },
      });
    }
  }

  await appendVersions(tx, {
    files: files.map((row) => ({ fileId: row.file.id, kind: row.kind })),
    notes: {
      outsideCompanyAddress: input.outsideCompanyAddress,
      outsideCompanyName: input.outsideCompanyName,
      revision,
      route: input.route,
    },
    submissionId: submission.id,
    uploadedById: studentId,
  });

  return Result.getOrThrow(
    draftRowOf(await readFolderSubmission(tx, submission.slug))
  );
};

const clearanceDecisionForStatus = (status: string) => {
  if (status === "approved") {
    return "cleared";
  }

  if (status === "needs_revision" || status === "rejected") {
    return "returned";
  }

  if (status === "submitted" || status === "under_review") {
    return "in_review";
  }

  return null;
};

const readFolderClearanceStateFor = async (
  db: DatabaseClient,
  input: { actor: Actor }
) => {
  const actorId = toBigIntId(input.actor.userId);
  const placementWhere: Prisma.PlacementWhereInput = {};

  if (input.actor.role === "adviser" && actorId !== null) {
    const assignments = await db.adviserAssignment.findMany({
      select: { programId: true, sectionId: true, termId: true },
      where: { adviserId: actorId, revokedAt: null, status: "active" },
    });

    if (assignments.length === 0) {
      return null;
    }

    const scopeFilters: Prisma.PlacementWhereInput[] = assignments.flatMap(
      (assignment) => {
        const filters: Prisma.PlacementWhereInput[] = [];

        if (assignment.sectionId !== null) {
          filters.push({ sectionId: assignment.sectionId });
        }

        if (assignment.programId !== null) {
          filters.push({
            OR: [
              { enrollment: { is: { termId: assignment.termId } } },
              {
                enrollmentId: null,
                section: { is: { termId: assignment.termId } },
              },
            ],
            programId: assignment.programId,
          });
        }

        return filters;
      }
    );

    if (scopeFilters.length === 0) {
      return null;
    }

    placementWhere.adviserId = actorId;
    placementWhere.OR = scopeFilters;
  } else if (input.actor.role === "student" && actorId !== null) {
    placementWhere.studentId = actorId;
  }

  const recordRow = await db.documentSubmission.findFirst({
    orderBy: { createdAt: "desc" },
    select: folderSubmissionSelect,
    where: {
      placement: placementWhere,
      requirement: { slug: { startsWith: "clearance-folder" } },
    },
  });

  if (recordRow === null) {
    return null;
  }

  const record = decode(folderSubmissionRowSchema, recordRow);

  const groups = revisionGroupsOf(record.documentSubmissionVersions);
  const latest = groups.at(-1);
  const status = record.status === "approved" ? "cleared" : "pending";

  const state: FolderClearanceState = {
    latestDecision: clearanceDecisionForStatus(record.status),
    status,
    submittedAt:
      record.submittedAt?.toISOString() ??
      latest?.group[0]?.createdAt.toISOString() ??
      null,
  };

  return state;
};

const updateRequirementModeTx = async (
  tx: TransactionClient,
  input: UpdateRequirementModeInput
) => {
  const actorId = requireActorId(input.actorId);

  const requirement = await tx.requirement.findFirst({
    select: {
      id: true,
      scopeProgramId: true,
      scopeSectionId: true,
      scopeTermId: true,
      scopeYearLevel: true,
      submissionMode: true,
    },
    where: {
      isCurrent: true,
      slug: input.requirementSlug,
      status: "active",
    },
  });

  if (requirement === null || requirement.scopeProgramId === null) {
    throw requirementsNotFoundError("requirement");
  }

  const assignmentRows = await tx.adviserAssignment.findMany({
    select: {
      programId: true,
      section: { select: { programId: true } },
      sectionId: true,
      termId: true,
      yearLevel: true,
    },
    where: { adviserId: actorId, revokedAt: null, status: "active" },
  });

  const assignments = assignmentRows.map((row) =>
    decode(requirementAdviserScopeSchema, row)
  );

  const requirementProgramId = requirement.scopeProgramId;

  const allowed = assignments.some((assignment) => {
    const programId =
      assignment.programId ?? assignment.section?.programId ?? null;

    if (programId !== requirementProgramId) {
      return false;
    }

    if (
      requirement.scopeTermId !== null &&
      assignment.termId !== requirement.scopeTermId
    ) {
      return false;
    }

    if (
      requirement.scopeSectionId !== null &&
      assignment.sectionId !== null &&
      assignment.sectionId !== requirement.scopeSectionId
    ) {
      return false;
    }

    return !(
      requirement.scopeYearLevel !== null &&
      assignment.yearLevel !== null &&
      assignment.yearLevel !== requirement.scopeYearLevel
    );
  });

  if (!allowed) {
    throw requirementsNotFoundError("requirement");
  }

  await tx.requirement.update({
    data: { updatedById: actorId, submissionMode: input.mode },
    where: { id: requirement.id },
  });

  return {
    auditEvents: [
      {
        action: "requirement.mode_update",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: {
          mode: input.mode,
          previousMode: requirement.submissionMode,
          requirementSlug: input.requirementSlug,
        },
        outcome: "done",
        targetId: input.requirementSlug,
        targetType: "requirement",
      },
    ],
    mode: input.mode,
    requirementSlug: input.requirementSlug,
  } satisfies UpdateRequirementModeResult;
};

const adviserPlacementRequirementFor = async (
  tx: TransactionClient,
  input: {
    actorId: bigint;
    placementSlug: string;
    requirementSlug: string;
  }
) => {
  const placement = await tx.placement.findUnique({
    select: {
      adviserId: true,
      enrollment: { select: { termId: true } },
      id: true,
      programId: true,
      section: { select: { termId: true } },
      sectionId: true,
      slug: true,
      student: { select: { email: true, id: true } },
      studentId: true,
    },
    where: { slug: input.placementSlug },
  });

  if (placement === null || placement.adviserId !== input.actorId) {
    throw requirementsNotFoundError("placement");
  }

  const scoped = await hasActiveAdviserPlacementScope(tx, {
    actorId: input.actorId,
    programId: placement.programId,
    sectionId: placement.sectionId,
    termId: placementTermIdOf(placement),
  });

  if (!scoped) {
    throw requirementsNotFoundError("placement");
  }

  const requirement = await tx.requirement.findFirst({
    select: { id: true, name: true, slug: true, submissionMode: true },
    where: {
      isCurrent: true,
      slug: input.requirementSlug,
      status: "active",
    },
  });

  if (requirement === null) {
    throw requirementsNotFoundError("requirement");
  }

  return { placement, requirement };
};

const physicalReceiptStatus = (
  mode: string,
  digitalApproved: boolean,
  existingStatus: DocumentSubmissionStatus | undefined
) => {
  if (mode === "physical" || mode === "either") {
    return "approved";
  }

  if (mode === "both" && digitalApproved) {
    return "approved";
  }

  return existingStatus ?? "pending_submission";
};

const recordPhysicalReceiptTx = async (
  tx: TransactionClient,
  input: RecordPhysicalReceiptInput
) => {
  const actorId = requireActorId(input.actorId);

  const { placement, requirement } = await adviserPlacementRequirementFor(tx, {
    actorId,
    placementSlug: input.placementSlug,
    requirementSlug: input.requirementSlug,
  });

  if (requirement.submissionMode === "digital") {
    throw requirementsConflictError("requirement_locked");
  }

  const existing = await tx.documentSubmission.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      approvedVersionId: true,
      id: true,
      physicalReceivedAt: true,
      requirementTemplate: { select: { id: true, versionNo: true } },
      requirementTemplateId: true,
      status: true,
    },
    where: {
      placementId: placement.id,
      requirementId: requirement.id,
      studentId: placement.studentId,
    },
  });

  const digitalApproved =
    existing?.approvedVersionId !== null &&
    existing?.approvedVersionId !== undefined;

  const mode = requirement.submissionMode;

  const finalStatus = physicalReceiptStatus(
    mode,
    digitalApproved,
    existing?.status
  );

  const { now } = input;

  const pinnedTemplate = await pinnedTemplateFor(tx, {
    existing,
    requirementId: requirement.id,
  });

  const pinnedTemplateId = pinnedTemplate?.id ?? null;

  const pinnedTemplateVersion = pinnedTemplate?.versionNo ?? null;

  const baseCreateData = {
    physicalReceivedAt: now,
    physicalReceivedById: actorId,
    physicalReceivedNote: input.note,
    placementId: placement.id,
    requirementId: requirement.id,
    requirementTemplateId: pinnedTemplateId,
    slug: randomUUID(),
    status: finalStatus,
    studentId: placement.studentId,
    updatedAt: now,
  };

  const createData =
    finalStatus === "approved"
      ? { ...baseCreateData, reviewedAt: now, reviewedById: actorId }
      : baseCreateData;

  const baseUpdateData = {
    physicalReceivedAt: now,
    physicalReceivedById: actorId,
    physicalReceivedNote: input.note,
    requirementTemplateId: pinnedTemplateId,
    status: finalStatus,
    updatedAt: now,
  };

  const updateData =
    finalStatus === "approved"
      ? {
          ...baseUpdateData,
          reviewFeedback: null,
          reviewedAt: now,
          reviewedById: actorId,
        }
      : baseUpdateData;

  const saved =
    existing === null
      ? await tx.documentSubmission.create({
          data: createData,
          select: {
            physicalReceivedAt: true,
            slug: true,
            status: true,
          },
        })
      : await tx.documentSubmission.update({
          data: updateData,
          select: {
            physicalReceivedAt: true,
            slug: true,
            status: true,
          },
          where: { id: existing.id },
        });

  if (saved.physicalReceivedAt === null) {
    throw requirementsDatabaseError(
      "submit_requirement",
      new Error("missing physical receipt timestamp")
    );
  }

  return {
    auditEvents: [
      {
        action: "requirement.physical_receipt",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: {
          mode,
          note: input.note,
          previousStatus: existing?.status ?? null,
          requirementSlug: requirement.slug,
          requirementTemplateId: pinnedTemplateId?.toString() ?? null,
          status: saved.status,
          templateVersionNo: pinnedTemplateVersion,
        },
        outcome: "done",
        targetId: saved.slug,
        targetType: "document_submission",
      },
    ],
    physicalReceivedAt: saved.physicalReceivedAt.toISOString(),
    placementSlug: placement.slug,
    requirementName: requirement.name,
    status: saved.status,
    studentEmail: placement.student.email,
    studentId: String(placement.studentId),
    submissionSlug: saved.slug,
  } satisfies RecordPhysicalReceiptResult;
};

const reviewRequirementTx = async (
  tx: TransactionClient,
  input: ReviewRequirementInput
) => {
  const actorId = requireActorId(input.actorId);

  const { placement, requirement } = await adviserPlacementRequirementFor(tx, {
    actorId,
    placementSlug: input.placementSlug,
    requirementSlug: input.requirementSlug,
  });

  const existing = await tx.documentSubmission.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      approvedVersionId: true,
      id: true,
      physicalReceivedAt: true,
      reviewFeedback: true,
      status: true,
    },
    where: {
      placementId: placement.id,
      requirementId: requirement.id,
      studentId: placement.studentId,
    },
  });

  if (existing === null) {
    throw requirementsConflictError("no_draft");
  }

  if (existing.status !== "submitted" && existing.status !== "under_review") {
    throw requirementsConflictError("submit_not_allowed_status");
  }

  if (input.decision === "return") {
    const updated = await tx.documentSubmission.update({
      data: {
        reviewFeedback: input.reason.trim(),
        reviewedAt: input.now,
        reviewedById: actorId,
        status: "needs_revision",
        updatedAt: input.now,
      },
      select: { slug: true, status: true },
      where: { id: existing.id },
    });

    return {
      auditEvents: [
        {
          action: "requirement.return",
          actorId: input.actorId,
          actorRole: input.actorRole,
          metadata: {
            previousFeedback: existing.reviewFeedback,
            previousStatus: existing.status,
            requirementSlug: requirement.slug,
          },
          outcome: "done",
          reason: input.reason.trim(),
          targetId: updated.slug,
          targetType: "document_submission",
        },
      ],
      placementSlug: placement.slug,
      requirementName: requirement.name,
      status: updated.status,
      studentEmail: placement.student.email,
      studentId: String(placement.studentId),
      submissionSlug: updated.slug,
    } satisfies ReviewRequirementResult;
  }

  if (requirement.submissionMode === "physical") {
    throw requirementsConflictError("requirement_locked");
  }

  const latestVersion = await tx.documentSubmissionVersion.findFirst({
    orderBy: { versionNo: "desc" },
    select: { createdAt: true, id: true, versionNo: true },
    where: { submissionId: existing.id },
  });

  if (latestVersion === null) {
    throw requirementsValidationError("draft_file_required");
  }

  const physicalReceived = existing.physicalReceivedAt !== null;

  const satisfied = requirement.submissionMode !== "both" || physicalReceived;

  const nextStatus = satisfied ? "approved" : "under_review";

  const updated = await tx.documentSubmission.update({
    data: {
      approvedVersionId: latestVersion.id,
      reviewFeedback: null,
      reviewedAt: input.now,
      reviewedById: actorId,
      status: nextStatus,
      updatedAt: input.now,
    },
    select: { slug: true, status: true },
    where: { id: existing.id },
  });

  return {
    auditEvents: [
      {
        action: "requirement.approve",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: {
          mode: requirement.submissionMode,
          physicalReceived,
          previousStatus: existing.status,
          requirementSlug: requirement.slug,
          versionNo: latestVersion.versionNo,
        },
        outcome: "done",
        targetId: updated.slug,
        targetType: "document_submission",
      },
    ],
    placementSlug: placement.slug,
    requirementName: requirement.name,
    status: updated.status,
    studentEmail: placement.student.email,
    studentId: String(placement.studentId),
    submissionSlug: updated.slug,
  } satisfies ReviewRequirementResult;
};

const readAdviserRequirementsFor = async (
  db: DatabaseClient,
  input: { actorId: string; placementSlug: string }
) => {
  const actorId = requireActorId(input.actorId);

  const placement = await db.placement.findFirst({
    select: {
      adviserId: true,
      company: { select: { registeredName: true } },
      enrollment: { select: { termId: true } },
      programId: true,
      section: { select: { termId: true } },
      sectionId: true,
      slug: true,
      status: true,
      student: { select: { id: true, name: true } },
    },
    where: { slug: input.placementSlug },
  });

  if (placement === null || placement.adviserId !== actorId) {
    return null;
  }

  const scoped = await hasActiveAdviserPlacementScope(db, {
    actorId,
    programId: placement.programId,
    sectionId: placement.sectionId,
    termId: placementTermIdOf(placement),
  });

  if (!scoped) {
    return null;
  }

  const facts = await readStudentRequirements(db, {
    userId: String(placement.student.id),
  });

  return {
    facts,
    placement: {
      companyName: placement.company.registeredName,
      placementSlug: placement.slug,
      status: placement.status,
      studentName: placement.student.name,
    },
  };
};

const runWithClient = async <A>(
  client: DatabaseClient,
  run: (tx: DatabaseClient) => Promise<A>
) => await run(client);

const createRequirementsRepositoryFor = (db: DatabaseClient) =>
  ({
    deleteFolderDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "delete_folder_draft"),
        try: async () => {
          const studentId = requireBigInt(input.actorId);

          const found = await folderDraftsFor(db, studentId);

          if (found === null || found.submission === null) {
            return { removed: false };
          }

          if (found.submission.status !== "pending_submission") {
            return { removed: false };
          }

          await db.documentSubmission.delete({
            where: { id: found.submission.id },
          });

          return { removed: true };
        },
      }),
    discardUpload: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "discard_upload"),
        try: async () =>
          await runWithClient(
            db,
            async (tx) => await discardUploadTx(tx, input)
          ),
      }),
    findRequirementTemplate: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "read_template"),
        try: async () => await findRequirementTemplateFile(db, input),
      }),
    readAdviserRequirements: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "read_requirements"),
        try: async () => await readAdviserRequirementsFor(db, input),
      }),
    readInitialRequirementsClearance: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "read_requirements"),
        try: async () => await readInitialRequirementsClearanceFor(db, input),
      }),
    readFolderClearanceState: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "read_folder_clearance"),
        try: async () => await readFolderClearanceStateFor(db, input),
      }),
    readFolderDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "read_folder_draft"),
        try: async () => {
          const studentId = requireBigInt(input.actorId);

          const found = await folderDraftsFor(db, studentId);

          if (found === null || found.submission === null) {
            return null;
          }

          if (found.submission.status === "approved") {
            return null;
          }

          const row = Result.getOrThrow(draftRowOf(found.submission));

          return isEmptyDraft(row) ? null : row;
        },
      }),
    readStudentRequirements: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "read_requirements"),
        try: async () => await readStudentRequirements(db, input),
      }),
    recordPhysicalReceipt: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "review_requirement"),
        try: async () =>
          await runWithClient(
            db,
            async (tx) => await recordPhysicalReceiptTx(tx, input)
          ),
      }),
    reviewRequirement: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "review_requirement"),
        try: async () =>
          await runWithClient(
            db,
            async (tx) => await reviewRequirementTx(tx, input)
          ),
      }),
    readUploadFile: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "read_upload_file"),
        try: async () => await readUploadFile(db, input),
      }),
    removeDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "remove_draft"),
        try: async () =>
          await runWithClient(db, async (tx) => await removeDraftTx(tx, input)),
      }),
    saveDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "save_draft"),
        try: async () =>
          await runWithClient(db, async (tx) => await saveDraftTx(tx, input)),
      }),
    saveFolderDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "save_draft"),
        try: async () =>
          await runWithClient(
            db,
            async (tx) => await saveFolderDraftTx(tx, input)
          ),
      }),
    submitFolder: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "submit_folder"),
        try: async () =>
          await runWithClient(
            db,
            async (tx) => await submitFolderTx(tx, input)
          ),
      }),
    submitRequirement: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "submit_requirement"),
        try: async () =>
          await runWithClient(
            db,
            async (tx) => await submitRequirementTx(tx, input)
          ),
      }),
    updateRequirementMode: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequirementsError(cause, "save_draft"),
        try: async () =>
          await runWithClient(
            db,
            async (tx) => await updateRequirementModeTx(tx, input)
          ),
      }),
  }) satisfies RequirementsRepositoryContract;

const runOnRepository = <A, E>(
  use: (repository: RequirementsRepositoryContract) => Effect.Effect<A, E>
) => withActiveDatabase((db) => use(createRequirementsRepositoryFor(db)));

export const createPrismaRequirementsRepository = () => {
  const repository: RequirementsRepositoryContract = {
    deleteFolderDraft: (input) =>
      runOnRepository((repo) => repo.deleteFolderDraft(input)),
    discardUpload: (input) =>
      runOnRepository((repo) => repo.discardUpload(input)),
    findRequirementTemplate: (input) =>
      runOnRepository((repo) => repo.findRequirementTemplate(input)),
    readAdviserRequirements: (input) =>
      runOnRepository((repo) => repo.readAdviserRequirements(input)),
    readInitialRequirementsClearance: (input) =>
      runOnRepository((repo) => repo.readInitialRequirementsClearance(input)),
    readFolderClearanceState: (input) =>
      runOnRepository((repo) => repo.readFolderClearanceState(input)),
    readFolderDraft: (input) =>
      runOnRepository((repo) => repo.readFolderDraft(input)),
    readStudentRequirements: (input) =>
      runOnRepository((repo) => repo.readStudentRequirements(input)),
    readUploadFile: (input) =>
      runOnRepository((repo) => repo.readUploadFile(input)),
    recordPhysicalReceipt: (input) =>
      runOnRepository((repo) => repo.recordPhysicalReceipt(input)),
    reviewRequirement: (input) =>
      runOnRepository((repo) => repo.reviewRequirement(input)),
    removeDraft: (input) => runOnRepository((repo) => repo.removeDraft(input)),
    saveDraft: (input) => runOnRepository((repo) => repo.saveDraft(input)),
    saveFolderDraft: (input) =>
      runOnRepository((repo) => repo.saveFolderDraft(input)),
    submitFolder: (input) =>
      runOnRepository((repo) => repo.submitFolder(input)),
    submitRequirement: (input) =>
      runOnRepository((repo) => repo.submitRequirement(input)),
    updateRequirementMode: (input) =>
      runOnRepository((repo) => repo.updateRequirementMode(input)),
  };

  return repository;
};
