import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { studentNoticeTemplates } from "@core/modules/notifications/notifications.public";
import {
  placementConflictError,
  placementNotFoundError,
  placementValidationError,
} from "@core/modules/placements/application/placement-errors";
import type { PlacementValidationReason } from "@core/modules/placements/application/placement-errors";
import type {
  PlacementRecordedEvents,
  PlacementWriteOutcome,
} from "@core/modules/placements/application/placement-writes";
import {
  createPlacementRecordedEvents,
  toPlacementWriteOutcome,
} from "@core/modules/placements/application/placement-writes";
import type {
  ClearanceDetail,
  ClearanceEvidenceInput,
  ClearanceRow,
  PlacementWorkflowRepositoryContract,
} from "@core/modules/placements/application/ports/placement-workflow-repository";
import type {
  ClearanceDecision,
  ClearanceEvidenceKind,
} from "@core/modules/placements/domain/lcc-workflow";
import {
  clearanceDecisionProblemReason,
  clearanceEvidenceKinds,
} from "@core/modules/placements/domain/lcc-workflow";
import type {
  PlacementOverview,
  PlacementStatusView,
} from "@core/modules/placements/domain/placement-views";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Result } from "effect";

import { asPlacementError } from "./persistence-errors";
import {
  adviserCoversPlacement,
  adviserPlacementWhere,
  placementTermIdOf,
} from "./placements-adviser-scope";
import {
  applicationForPlacementSchema,
  adviserAssignmentAdviserIdRowSchema,
  idRowSchema,
  placementCoreRecordSchema,
  placementMinutesRowSchema,
  programHoursRowSchema,
  slugRowSchema,
  submissionRecordSchema,
  versionNoRowSchema,
  workflowAdviserRowSchema,
  workflowEnrollmentRowSchema,
  workflowFileRowSchema,
} from "./placements-row-schemas";

type TransactionClient = DatabaseClient;

const conflictError = placementConflictError;
const notFoundError = placementNotFoundError;
const validationError = placementValidationError;

type PlacementDatabaseReason = Parameters<typeof asPlacementError>[1];

const decode = <A>(
  reason: PlacementDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asPlacementError(cause, reason));

const dbResultCall = <A>(
  reason: PlacementDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asPlacementError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

const requireBigInt = (value: string, reason: PlacementValidationReason) => {
  const parsed = toBigIntId(value);

  if (parsed === null) {
    throw validationError(reason);
  }

  return parsed;
};

const actorBigInt = (actor: Actor) => toBigIntId(actor.userId);

const isOneOf = <T extends string>(
  values: readonly T[],
  value: string | null | undefined
): value is T =>
  value !== null &&
  value !== undefined &&
  values.some((candidate) => candidate === value);

const kindOf = (value: string | null) =>
  isOneOf(clearanceEvidenceKinds, value) ? value : null;

const optionalText = (value: string | null) =>
  value === null || value.trim().length === 0 ? null : value.trim();

const optionalDate = (value: string | null) => {
  if (value === null || value.trim().length === 0) {
    return null;
  }

  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const placementStatusToDomain: (status: string) => PlacementStatusView = (
  status
) => {
  if (status === "completed") {
    return "completed";
  }

  if (status === "cancelled" || status === "terminated") {
    return "ended";
  }

  return "active";
};

const ongoingStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

const fileSelect = {
  checksumSha256: true,
  id: true,
  originalFilename: true,
  scanStatus: true,
  sizeBytes: true,
  slug: true,
  uploadedById: true,
} as const;

type FileRecord = Prisma.FileGetPayload<{ select: typeof fileSelect }>;

const resolveFile = async (client: TransactionClient, slug: string) => {
  const file = await client.file.findUnique({
    select: fileSelect,
    where: { slug },
  });

  if (file === null) {
    throw validationError("evidence_file_invalid");
  }

  return decodeRowResult(workflowFileRowSchema, file);
};

const requireOwnedCleanFile: (
  client: TransactionClient,
  input: { slug: string; uploaderId: bigint }
) => Promise<Result.Result<FileRecord, RowDecodeError>> = async (
  client: TransactionClient,
  input: { slug: string; uploaderId: bigint }
) => {
  const fileResult = await resolveFile(client, input.slug);

  if (Result.isFailure(fileResult)) {
    return Result.fail(fileResult.failure);
  }

  const file = fileResult.success;

  if (file.uploadedById !== input.uploaderId) {
    throw validationError("evidence_not_owned");
  }

  if (file.scanStatus !== "clean") {
    throw conflictError("file_not_ready_review");
  }

  return Result.succeed(file);
};

const placementCoreSelect = {
  adviser: { select: { id: true, name: true } },
  adviserId: true,
  application: { select: { slug: true } },
  applicationId: true,
  carryOverMinutes: true,
  company: { select: { registeredName: true, slug: true } },
  companyId: true,
  confirmedAt: true,
  enrollment: {
    select: {
      id: true,
      programId: true,
      sectionId: true,
      termId: true,
    },
  },
  enrollmentId: true,
  externalRequestId: true,
  id: true,
  officialCompletionDate: true,
  officialStartDate: true,
  program: {
    select: {
      abbreviation: true,
      id: true,
      institutionId: true,
      requiredHoursDefault: true,
    },
  },
  programId: true,
  requiredHoursSnapshot: true,
  section: { select: { generatedName: true, id: true, termId: true } },
  sectionId: true,
  slug: true,
  source: true,
  status: true,
  student: { select: { email: true, id: true, name: true } },
  studentId: true,
  supervisorName: true,
} as const;

type PlacementRecord = Prisma.PlacementGetPayload<{
  select: typeof placementCoreSelect;
}>;

const readPlacementBySlug = async (client: TransactionClient, slug: string) => {
  const placement = await client.placement.findUnique({
    select: placementCoreSelect,
    where: { slug },
  });

  if (placement === null) {
    throw notFoundError("placement");
  }

  return decodeRowResult(placementCoreRecordSchema, placement);
};

const approvedMinutesFor: (
  client: TransactionClient,
  placement: PlacementRecord
) => Promise<Result.Result<number, RowDecodeError>> = async (
  client: TransactionClient,
  placement: PlacementRecord
) => {
  const timeRows = await client.timeRecord.findMany({
    select: { renderedMinutes: true },
    where: { placementId: placement.id, status: "approved" },
  });

  const rowsResult = Result.all(
    timeRows.map((row) => decodeRowResult(placementMinutesRowSchema, row))
  );

  if (Result.isFailure(rowsResult)) {
    return Result.fail(rowsResult.failure);
  }

  return Result.succeed(
    placement.carryOverMinutes +
      rowsResult.success.reduce(
        (total, row) => total + (row.renderedMinutes ?? 0),
        0
      )
  );
};

const targetMinutesOf = (placement: PlacementRecord) =>
  placement.requiredHoursSnapshot > 0
    ? placement.requiredHoursSnapshot * 60
    : null;

const latestEnrollmentFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const enrollment = await client.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: {
      id: true,
      program: { select: { institutionId: true, requiredHoursDefault: true } },
      programId: true,
      sectionId: true,
      student: { select: { email: true } },
      termId: true,
    },
    where: { status: "enrolled", studentId },
  });

  if (enrollment === null) {
    throw conflictError("student_no_active_enrollment");
  }

  return decodeRowResult(workflowEnrollmentRowSchema, enrollment);
};

type DecodedEnrollment = Result.Result.Success<
  Awaited<ReturnType<typeof latestEnrollmentFor>>
>;

const adviserScopeWhere = (input: {
  programId: bigint | null;
  sectionId: bigint | null;
  termId: bigint | null;
}) => {
  const ors: Prisma.AdviserAssignmentWhereInput[] = [];

  if (input.programId !== null && input.termId !== null) {
    ors.push({
      programId: input.programId,
      sectionId: null,
      termId: input.termId,
    });
  }

  if (input.sectionId !== null) {
    ors.push({ sectionId: input.sectionId });
  }

  return ors;
};

const adviserIdForScope = async (
  client: TransactionClient,
  input: {
    programId: bigint | null;
    sectionId: bigint | null;
    termId: bigint | null;
  }
) => {
  const ors = adviserScopeWhere(input);

  if (ors.length === 0) {
    return Result.succeed<bigint | null>(null);
  }

  const assignment = await client.adviserAssignment.findFirst({
    orderBy: { createdAt: "desc" },
    select: { adviserId: true },
    where: { OR: ors, status: "active" },
  });

  return assignment === null
    ? Result.succeed<bigint | null>(null)
    : Result.map(
        decodeRowResult(adviserAssignmentAdviserIdRowSchema, assignment),
        (decoded) => decoded.adviserId
      );
};

const adviserHasScopeAssignment = async (
  client: TransactionClient,
  input: {
    adviserId: bigint;
    programId: bigint | null;
    sectionId: bigint | null;
    termId: bigint | null;
  }
) => {
  const ors = adviserScopeWhere(input);

  if (ors.length === 0) {
    return false;
  }

  const assignment = await client.adviserAssignment.findFirst({
    select: { id: true },
    where: { adviserId: input.adviserId, OR: ors, status: "active" },
  });

  return assignment !== null;
};

const recordStudentNotice = (
  events: PlacementRecordedEvents,
  input: {
    relatedId: string;
    relatedType: string;
    student: { email: string; id: bigint };
    template: (typeof studentNoticeTemplates)[keyof typeof studentNoticeTemplates];
    variables: Record<string, string>;
  }
) => {
  events.notices.push({
    recipient: { email: input.student.email, userId: String(input.student.id) },
    relatedId: input.relatedId,
    relatedType: input.relatedType,
    template: input.template,
    variables: input.variables,
  });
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

const paramsOf = (notes: string | null) => new URLSearchParams(notes ?? "");

const revisionOfNotes = (notes: string | null) => {
  const parsed = Number(paramsOf(notes).get("revision"));

  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
};

const ensureRequirement = async (
  client: TransactionClient,
  input: {
    createdById: bigint;
    name: string;
    placement: PlacementRecord;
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
    return decodeRowResult(idRowSchema, existing);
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

  return decodeRowResult(idRowSchema, created);
};

const clearanceRequirementSlug = (placementSlug: string) =>
  `clearance-folder-${placementSlug}`;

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

  const baseVersionResult =
    latest === null
      ? Result.succeed<number>(0)
      : Result.map(
          decodeRowResult(versionNoRowSchema, latest),
          (decoded) => decoded.versionNo
        );

  if (Result.isFailure(baseVersionResult)) {
    return Result.fail(baseVersionResult.failure);
  }

  const baseVersion = baseVersionResult.success;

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

  return Result.succeed(undefined);
};

const submissionSelect = {
  createdAt: true,
  documentSubmissionVersions: {
    orderBy: { versionNo: "asc" },
    select: {
      createdAt: true,
      file: {
        select: {
          originalFilename: true,
          sizeBytes: true,
          slug: true,
        },
      },
      fileId: true,
      id: true,
      submissionNotes: true,
      versionNo: true,
    },
  },
  id: true,
  placement: { select: placementCoreSelect },
  requirement: { select: { slug: true } },
  reviewFeedback: true,
  reviewedAt: true,
  reviewedById: true,
  slug: true,
  status: true,
  studentId: true,
  submittedAt: true,
  updatedAt: true,
} as const;

type SubmissionRecord = Prisma.DocumentSubmissionGetPayload<{
  select: typeof submissionSelect;
}>;

type VersionRecord = SubmissionRecord["documentSubmissionVersions"][number];

const evidenceOf: (versions: VersionRecord[]) => ClearanceRow["evidence"] = (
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

const revisionGroupsOf = (versions: VersionRecord[]) => {
  const groups = new Map<number, VersionRecord[]>();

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

const latestRevisionOf = (record: SubmissionRecord) => {
  const groups = revisionGroupsOf(record.documentSubmissionVersions);
  const last = groups.at(-1);

  return last?.revision ?? 0;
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

const clearanceRevisionRows = (
  record: SubmissionRecord,
  latestRevision: number | undefined,
  latestDecision: ClearanceRow["latestDecision"]
) =>
  revisionGroupsOf(record.documentSubmissionVersions).map((entry) => {
    const isLatest = entry.revision === latestRevision;
    const [first] = entry.group;

    return {
      decidedAt: isLatest ? (record.reviewedAt?.toISOString() ?? null) : null,
      decision: isLatest
        ? (latestDecision ?? "in_review")
        : ("returned" as const),
      evidence: evidenceOf(entry.group),
      id: record.slug,
      returnReason:
        isLatest && latestDecision === "returned"
          ? record.reviewFeedback
          : null,
      revision: entry.revision,
      submittedAt: (first?.createdAt ?? record.createdAt).toISOString(),
    };
  });

const clearanceSubmittedAtOf = (
  record: SubmissionRecord,
  latest: { group: VersionRecord[] } | undefined
) =>
  record.submittedAt?.toISOString() ??
  latest?.group[0]?.createdAt.toISOString() ??
  null;

const toClearanceRow = (recordInput: SubmissionRecord) =>
  Result.map(decodeRowResult(submissionRecordSchema, recordInput), (record) => {
    const groups = revisionGroupsOf(record.documentSubmissionVersions);
    const latest = groups.at(-1);

    const latestDecision: "in_review" | "returned" | "cleared" | null =
      clearanceDecisionForStatus(record.status);

    const status: "pending" | "cleared" | "cancelled" =
      record.status === "approved" ? "cleared" : "pending";

    const revisions = clearanceRevisionRows(
      record,
      latest?.revision,
      latestDecision
    );

    return {
      adviserName: record.placement.adviser?.name ?? null,
      applicationId: record.placement.application?.slug ?? null,
      companyId: record.placement.company.slug,
      companyName: record.placement.company.registeredName,
      evidence: latest === undefined ? [] : evidenceOf(latest.group),
      id: record.slug,
      latestDecision,
      latestRevision: latest?.revision ?? null,
      placementId: record.placement.slug,
      programCode: record.placement.program.abbreviation,
      returnReason:
        latestDecision === "returned" ? record.reviewFeedback : null,
      revisions,
      status,
      studentName: record.placement.student.name,
      submittedAt: clearanceSubmittedAtOf(record, latest),
    } satisfies ClearanceRow;
  });

const outsideOf = (recordInput: SubmissionRecord) =>
  Result.map(decodeRowResult(submissionRecordSchema, recordInput), (record) => {
    const groups = revisionGroupsOf(record.documentSubmissionVersions);
    const latest = groups.at(-1);
    const [first] = latest?.group ?? [];

    if (first === undefined) {
      return { outsideCompanyAddress: null, outsideCompanyName: null };
    }

    const params = paramsOf(first.submissionNotes);

    return {
      outsideCompanyAddress: params.get("outsideAddress"),
      outsideCompanyName: params.get("outsideName"),
    };
  });

const toClearanceDetail = (record: SubmissionRecord) =>
  Result.flatMap(toClearanceRow(record), (row) =>
    Result.map(outsideOf(record), (outside) => ({ ...row, ...outside }))
  );

const readSubmission = async (client: TransactionClient, slug: string) => {
  const record = await client.documentSubmission.findUnique({
    select: submissionSelect,
    where: { slug },
  });

  if (record === null) {
    throw notFoundError("submission");
  }

  return decodeRowResult(submissionRecordSchema, record);
};

type DecodedSubmission = Result.Result.Success<
  Awaited<ReturnType<typeof readSubmission>>
>;

const findSubmissionFor = async (
  client: TransactionClient,
  input: { placementId: bigint; requirementSlug: string }
) => {
  const record = await client.documentSubmission.findFirst({
    orderBy: { createdAt: "desc" },
    select: submissionSelect,
    where: {
      placementId: input.placementId,
      requirement: { slug: input.requirementSlug },
    },
  });

  return record === null
    ? Result.succeed<DecodedSubmission | null>(null)
    : decodeRowResult(submissionRecordSchema, record);
};

const validateEvidence: (
  client: TransactionClient,
  input: {
    evidence: readonly ClearanceEvidenceInput[];
    studentId: bigint;
  }
) => Promise<Result.Result<EvidenceFile[], RowDecodeError>> = async (
  client: TransactionClient,
  input: {
    evidence: readonly ClearanceEvidenceInput[];
    studentId: bigint;
  }
) => {
  const kinds = new Set(input.evidence.map((row) => row.kind));

  for (const kind of clearanceEvidenceKinds) {
    if (!kinds.has(kind)) {
      throw validationError("evidence_required", { kind });
    }
  }

  const files = await Promise.all(
    input.evidence.map(async (row) => {
      const fileResult = await requireOwnedCleanFile(client, {
        slug: row.documentId,
        uploaderId: input.studentId,
      });

      return fileResult.pipe(Result.map((file) => ({ file, kind: row.kind })));
    })
  );

  return Result.all(files);
};

const createPortalPlacement = async (
  client: TransactionClient,
  input: {
    application: {
      enrollmentId: bigint | null;
      id: bigint;
      posting: {
        companyId: bigint;
        id: bigint;
        location: string;
        positionTitle: string;
        postingPrograms: { programId: bigint }[];
        schedule: string | null;
        workArrangement: "onsite";
      };
      studentId: bigint;
    };
    studentId: bigint;
  }
) => {
  let enrollmentResult: Result.Result<DecodedEnrollment, RowDecodeError>;

  if (input.application.enrollmentId === null) {
    enrollmentResult = await latestEnrollmentFor(client, input.studentId);
  } else {
    const enrollment = await client.enrollment.findUnique({
      select: {
        id: true,
        program: {
          select: { institutionId: true, requiredHoursDefault: true },
        },
        programId: true,
        sectionId: true,
        student: { select: { email: true } },
        termId: true,
      },
      where: { id: input.application.enrollmentId },
    });

    if (enrollment === null) {
      throw validationError("student_record_missing");
    }

    enrollmentResult = decodeRowResult(workflowEnrollmentRowSchema, enrollment);
  }

  if (Result.isFailure(enrollmentResult)) {
    return Result.fail(enrollmentResult.failure);
  }

  const decodedEnrollment = enrollmentResult.success;

  const programId =
    decodedEnrollment.programId ??
    input.application.posting.postingPrograms[0]?.programId;

  if (programId === undefined || programId === null) {
    throw validationError("student_record_missing");
  }

  const programRow = await client.program.findUnique({
    select: { requiredHoursDefault: true },
    where: { id: programId },
  });

  if (programRow === null) {
    throw validationError("student_record_missing");
  }

  const programResult = decodeRowResult(programHoursRowSchema, programRow);

  if (Result.isFailure(programResult)) {
    return Result.fail(programResult.failure);
  }

  const program = programResult.success;

  const adviserIdResult = await adviserIdForScope(client, {
    programId,
    sectionId: decodedEnrollment.sectionId,
    termId: decodedEnrollment.termId,
  });

  if (Result.isFailure(adviserIdResult)) {
    return Result.fail(adviserIdResult.failure);
  }

  const adviserId = adviserIdResult.success;

  const cohortSetting = await client.programCohortSettings.findUnique({
    where: {
      termId_programId: {
        programId,
        termId: decodedEnrollment.termId,
      },
    },
  });

  const createdRow = await client.placement.create({
    data: {
      adviserId,
      applicationId: input.application.id,
      companyId: input.application.posting.companyId,
      creditCeilingHoursSnapshot: cohortSetting?.creditCeilingHours ?? null,
      enrollmentId: decodedEnrollment.id,
      pefThresholdHoursSnapshot: cohortSetting?.pefThresholdHours ?? null,
      positionTitle: input.application.posting.positionTitle,
      postingId: input.application.posting.id,
      programId,
      requiredHoursSnapshot:
        cohortSetting?.requiredHours ?? program.requiredHoursDefault,
      schedule: input.application.posting.schedule,
      slug: randomUUID(),
      source: "internal",
      status: "pending_requirements",
      studentId: input.studentId,
      workArrangement: input.application.posting.workArrangement,
      workLocation: input.application.posting.location,
    },
    select: { slug: true },
  });

  const createdResult = decodeRowResult(slugRowSchema, createdRow);

  if (Result.isFailure(createdResult)) {
    return Result.fail(createdResult.failure);
  }

  return await readPlacementBySlug(client, createdResult.success.slug);
};

const placementForApplication = async (
  client: TransactionClient,
  input: { applicationSlug: string; studentId: bigint }
) => {
  const application = await client.application.findUnique({
    select: {
      enrollmentId: true,
      id: true,
      posting: {
        select: {
          companyId: true,
          id: true,
          location: true,
          positionTitle: true,
          postingPrograms: { select: { programId: true } },
          schedule: true,
          workArrangement: true,
        },
      },
      status: true,
      studentId: true,
    },
    where: { slug: input.applicationSlug },
  });

  if (application === null) {
    throw notFoundError("application");
  }

  const decodedResult = decodeRowResult(
    applicationForPlacementSchema,
    application
  );

  if (Result.isFailure(decodedResult)) {
    return Result.fail(decodedResult.failure);
  }

  const decodedApplication = decodedResult.success;

  if (decodedApplication.studentId !== input.studentId) {
    throw notFoundError("application");
  }

  if (decodedApplication.status !== "offer_accepted") {
    throw conflictError("placement_offer_not_accepted");
  }

  const existingRow = await client.placement.findUnique({
    select: placementCoreSelect,
    where: { applicationId: decodedApplication.id },
  });

  if (existingRow !== null) {
    return decodeRowResult(placementCoreRecordSchema, existingRow);
  }

  return await createPortalPlacement(client, {
    application: decodedApplication,
    studentId: input.studentId,
  });
};

const placementForOutside = async (
  client: TransactionClient,
  input: {
    acceptanceFileId: bigint;
    outsideHost: { address: string; name: string };
    studentId: bigint;
  }
) => {
  const existingRow = await client.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: placementCoreSelect,
    where: {
      source: "external",
      status: { in: [...ongoingStatuses] },
      studentId: input.studentId,
    },
  });

  if (existingRow !== null) {
    return decodeRowResult(placementCoreRecordSchema, existingRow);
  }

  const enrollmentResult = await latestEnrollmentFor(client, input.studentId);

  if (Result.isFailure(enrollmentResult)) {
    return Result.fail(enrollmentResult.failure);
  }

  const enrollment = enrollmentResult.success;

  const companyRow = await client.company.create({
    data: {
      address: input.outsideHost.address,
      contactEmail: enrollment.student.email,
      contactPhone: "",
      industry: "Other",
      institutionId: enrollment.program.institutionId,
      registeredName: input.outsideHost.name,
      slug: randomUUID(),
      source: "student_submitted",
      status: "draft",
      submittedById: input.studentId,
    },
    select: { id: true },
  });

  const companyResult = decodeRowResult(idRowSchema, companyRow);

  if (Result.isFailure(companyResult)) {
    return Result.fail(companyResult.failure);
  }

  const company = companyResult.success;

  const externalRow = await client.externalPlacementRequest.create({
    data: {
      companyId: company.id,
      companyReviewStatus: "not_required",
      enrollmentId: enrollment.id,
      positionTitle: "On-the-Job Training",
      proofOfAcceptanceFileId: input.acceptanceFileId,
      slug: randomUUID(),
      status: "submitted",
      studentId: input.studentId,
      submittedAt: new Date(),
      workLocation: input.outsideHost.address,
    },
    select: { id: true },
  });

  const externalResult = decodeRowResult(idRowSchema, externalRow);

  if (Result.isFailure(externalResult)) {
    return Result.fail(externalResult.failure);
  }

  const external = externalResult.success;

  const adviserIdResult = await adviserIdForScope(client, {
    programId: enrollment.programId,
    sectionId: enrollment.sectionId,
    termId: enrollment.termId,
  });

  if (Result.isFailure(adviserIdResult)) {
    return Result.fail(adviserIdResult.failure);
  }

  const adviserId = adviserIdResult.success;

  const cohortSetting = await client.programCohortSettings.findUnique({
    where: {
      termId_programId: {
        programId: enrollment.programId,
        termId: enrollment.termId,
      },
    },
  });

  const createdRow = await client.placement.create({
    data: {
      adviserId,
      companyId: company.id,
      creditCeilingHoursSnapshot: cohortSetting?.creditCeilingHours ?? null,
      enrollmentId: enrollment.id,
      externalRequestId: external.id,
      pefThresholdHoursSnapshot: cohortSetting?.pefThresholdHours ?? null,
      positionTitle: "On-the-Job Training",
      programId: enrollment.programId,
      requiredHoursSnapshot:
        cohortSetting?.requiredHours ?? enrollment.program.requiredHoursDefault,
      sectionId: enrollment.sectionId,
      slug: randomUUID(),
      source: "external",
      status: "pending_requirements",
      studentId: input.studentId,
      workLocation: input.outsideHost.address,
    },
    select: { slug: true },
  });

  const createdResult = decodeRowResult(slugRowSchema, createdRow);

  if (Result.isFailure(createdResult)) {
    return Result.fail(createdResult.failure);
  }

  return await readPlacementBySlug(client, createdResult.success.slug);
};

interface RequestClearanceInput {
  actorId: string;
  applicationId: string | null;
  evidence: readonly ClearanceEvidenceInput[];
  outsideHost: { address: string; name: string } | null;
}

interface EvidenceFile {
  file: FileRecord;
  kind: ClearanceEvidenceKind;
}

const placementForClearance = async (
  tx: TransactionClient,
  input: {
    acceptanceFileId: bigint;
    applicationSlug: string | null;
    outsideHost: { address: string; name: string } | null;
    studentId: bigint;
  }
) => {
  if (input.applicationSlug === null) {
    return await placementForOutside(tx, {
      acceptanceFileId: input.acceptanceFileId,
      outsideHost: input.outsideHost ?? { address: "", name: "" },
      studentId: input.studentId,
    });
  }

  return await placementForApplication(tx, {
    applicationSlug: input.applicationSlug,
    studentId: input.studentId,
  });
};

const receiptForExistingClearance: (
  existing: SubmissionRecord | null
) => Result.Result<ClearanceDetail | null, RowDecodeError> = (
  existing: SubmissionRecord | null
) => {
  if (existing === null) {
    return Result.succeed(null);
  }

  if (existing.status === "submitted" || existing.status === "under_review") {
    return toClearanceDetail(existing);
  }

  if (existing.status === "approved") {
    throw conflictError("clearance_already_exists");
  }

  return Result.succeed(null);
};

const revisionForClearance = (
  existing: SubmissionRecord | null,
  isDraft: boolean
) => {
  if (existing === null) {
    return 1;
  }

  return isDraft
    ? Math.max(1, latestRevisionOf(existing))
    : latestRevisionOf(existing) + 1;
};

const clearanceNotes = (
  input: RequestClearanceInput,
  revision: number,
  route: string
) => ({
  outsideCompanyAddress: input.outsideHost?.address ?? null,
  outsideCompanyName: input.outsideHost?.name ?? null,
  revision,
  route,
});

const auditClearanceSubmit = (
  events: PlacementRecordedEvents,
  input: {
    actorId: string;
    evidenceCount: number;
    revision: number;
    slug: string;
  }
) => {
  events.audits.push({
    action: "clearance.submit",
    actorId: input.actorId,
    actorRole: "student",
    metadata: { evidenceCount: input.evidenceCount, revision: input.revision },
    outcome: "done",
    targetId: input.slug,
    targetType: "document_submission",
  });
};

const submitNewClearance = async (
  tx: TransactionClient,
  events: PlacementRecordedEvents,
  input: {
    actorId: string;
    files: EvidenceFile[];
    placement: PlacementRecord;
    request: RequestClearanceInput;
    requirementId: bigint;
    revision: number;
    route: string;
    studentId: bigint;
  }
) => {
  const createdRow = await tx.documentSubmission.create({
    data: {
      placementId: input.placement.id,
      requirementId: input.requirementId,
      slug: randomUUID(),
      status: "submitted",
      studentId: input.studentId,
      submittedAt: new Date(),
    },
    select: submissionSelect,
  });

  const createdResult = decodeRowResult(submissionRecordSchema, createdRow);

  if (Result.isFailure(createdResult)) {
    return Result.fail(createdResult.failure);
  }

  const created = createdResult.success;

  const versionsResult = await appendVersions(tx, {
    files: input.files.map((row) => ({ fileId: row.file.id, kind: row.kind })),
    notes: clearanceNotes(input.request, input.revision, input.route),
    submissionId: created.id,
    uploadedById: input.studentId,
  });

  if (Result.isFailure(versionsResult)) {
    return Result.fail(versionsResult.failure);
  }

  auditClearanceSubmit(events, {
    actorId: input.actorId,
    evidenceCount: input.files.length,
    revision: input.revision,
    slug: created.slug,
  });

  const submissionResult = await readSubmission(tx, created.slug);

  if (Result.isFailure(submissionResult)) {
    return Result.fail(submissionResult.failure);
  }

  return Result.map(toClearanceDetail(submissionResult.success), (clearance) =>
    toPlacementWriteOutcome(clearance, events)
  );
};

const promoteDraftClearance = async (
  tx: TransactionClient,
  input: {
    existing: SubmissionRecord;
    files: EvidenceFile[];
    request: RequestClearanceInput;
    revision: number;
    route: string;
    studentId: bigint;
  }
) => {
  const groups = revisionGroupsOf(input.existing.documentSubmissionVersions);
  const draftGroup = groups.at(-1);

  const matchesDraft =
    draftGroup !== undefined &&
    draftGroup.revision === input.revision &&
    evidenceOf(draftGroup.group).length === input.files.length;

  if (matchesDraft) {
    await tx.documentSubmission.update({
      data: { status: "submitted", submittedAt: new Date() },
      where: { id: input.existing.id },
    });

    return;
  }

  await tx.documentSubmissionVersion.deleteMany({
    where: {
      id: {
        in: input.existing.documentSubmissionVersions
          .filter(
            (version) =>
              revisionOfNotes(version.submissionNotes) === input.revision
          )
          .map((version) => version.id),
      },
    },
  });
  await tx.documentSubmission.update({
    data: { status: "submitted", submittedAt: new Date() },
    where: { id: input.existing.id },
  });
  await appendVersions(tx, {
    files: input.files.map((row) => ({ fileId: row.file.id, kind: row.kind })),
    notes: clearanceNotes(input.request, input.revision, input.route),
    submissionId: input.existing.id,
    uploadedById: input.studentId,
  });
};

const resubmitClearance = async (
  tx: TransactionClient,
  input: {
    existing: SubmissionRecord;
    files: EvidenceFile[];
    request: RequestClearanceInput;
    revision: number;
    route: string;
    studentId: bigint;
  }
) => {
  await tx.documentSubmission.update({
    data: {
      reviewFeedback: null,
      reviewedAt: null,
      reviewedById: null,
      status: "submitted",
      submittedAt: new Date(),
    },
    where: { id: input.existing.id },
  });
  await appendVersions(tx, {
    files: input.files.map((row) => ({ fileId: row.file.id, kind: row.kind })),
    notes: clearanceNotes(input.request, input.revision, input.route),
    submissionId: input.existing.id,
    uploadedById: input.studentId,
  });
};

const submitExistingClearance = async (
  tx: TransactionClient,
  events: PlacementRecordedEvents,
  input: {
    actorId: string;
    existing: SubmissionRecord;
    files: EvidenceFile[];
    isDraft: boolean;
    request: RequestClearanceInput;
    revision: number;
    route: string;
    studentId: bigint;
  }
) => {
  await (input.isDraft
    ? promoteDraftClearance(tx, input)
    : resubmitClearance(tx, input));

  auditClearanceSubmit(events, {
    actorId: input.actorId,
    evidenceCount: input.files.length,
    revision: input.revision,
    slug: input.existing.slug,
  });

  const submissionResult = await readSubmission(tx, input.existing.slug);

  if (Result.isFailure(submissionResult)) {
    return Result.fail(submissionResult.failure);
  }

  return Result.map(toClearanceDetail(submissionResult.success), (clearance) =>
    toPlacementWriteOutcome(clearance, events)
  );
};

const requestClearanceTx: (
  tx: TransactionClient,
  input: RequestClearanceInput
) => Promise<
  Result.Result<PlacementWriteOutcome<ClearanceDetail>, RowDecodeError>
> = async (tx: TransactionClient, input: RequestClearanceInput) => {
  const events = createPlacementRecordedEvents();
  const studentId = requireBigInt(input.actorId, "student_record_missing");

  const filesResult = await validateEvidence(tx, {
    evidence: input.evidence,
    studentId,
  });

  if (Result.isFailure(filesResult)) {
    return Result.fail(filesResult.failure);
  }

  const files = filesResult.success;

  const acceptance = files.find((row) => row.kind === "company_acceptance");

  if (acceptance === undefined) {
    throw validationError("evidence_required", { kind: "company_acceptance" });
  }

  const applicationSlug = optionalText(input.applicationId);

  const placementResult = await placementForClearance(tx, {
    acceptanceFileId: acceptance.file.id,
    applicationSlug,
    outsideHost: input.outsideHost,
    studentId,
  });

  if (Result.isFailure(placementResult)) {
    return Result.fail(placementResult.failure);
  }

  const placement = placementResult.success;

  const termId = placement.enrollment?.termId ?? null;

  const requirementResult = await ensureRequirement(tx, {
    createdById: studentId,
    name: "Clearance folder",
    placement,
    slug: clearanceRequirementSlug(placement.slug),
    stage: "pre_deployment",
    termId,
  });

  if (Result.isFailure(requirementResult)) {
    return Result.fail(requirementResult.failure);
  }

  const requirement = requirementResult.success;

  const existingResult = await findSubmissionFor(tx, {
    placementId: placement.id,
    requirementSlug: clearanceRequirementSlug(placement.slug),
  });

  if (Result.isFailure(existingResult)) {
    return Result.fail(existingResult.failure);
  }

  const existing = existingResult.success;

  const receiptResult = receiptForExistingClearance(existing);

  if (Result.isFailure(receiptResult)) {
    return Result.fail(receiptResult.failure);
  }

  if (receiptResult.success !== null) {
    return Result.succeed(
      toPlacementWriteOutcome(receiptResult.success, events)
    );
  }

  const route = applicationSlug === null ? "outside" : "portal";

  const isDraft = existing !== null && existing.status === "pending_submission";

  const revision = revisionForClearance(existing, isDraft);

  if (existing === null) {
    return await submitNewClearance(tx, events, {
      actorId: input.actorId,
      files,
      placement,
      request: input,
      requirementId: requirement.id,
      revision,
      route,
      studentId,
    });
  }

  return await submitExistingClearance(tx, events, {
    actorId: input.actorId,
    existing,
    files,
    isDraft,
    request: input,
    revision,
    route,
    studentId,
  });
};

interface DecideClearanceInput {
  actor: Actor;
  clearanceId: string;
  decision: ClearanceDecision;
  endsAt: string | null;
  expectedRevision: number;
  reason: string;
  startsAt: string | null;
  supervisorName: string;
}

const returnClearanceDecisionTx = async (
  tx: TransactionClient,
  events: PlacementRecordedEvents,
  input: {
    actorId: bigint;
    decided: DecideClearanceInput;
    latestRevision: number;
    now: Date;
    record: SubmissionRecord;
  }
) => {
  await tx.documentSubmission.update({
    data: {
      reviewFeedback: input.decided.reason,
      reviewedAt: input.now,
      reviewedById: input.actorId,
      status: "needs_revision",
    },
    where: { id: input.record.id },
  });
  events.audits.push({
    action: "clearance.return",
    actorId: input.decided.actor.userId,
    actorRole: input.decided.actor.role,
    metadata: { revision: input.latestRevision },
    outcome: "done",
    reason: input.decided.reason,
    targetId: input.record.slug,
    targetType: "document_submission",
  });
  recordStudentNotice(events, {
    relatedId: input.record.slug,
    relatedType: "document_submission",
    student: input.record.placement.student,
    template: studentNoticeTemplates.clearanceReturned,
    variables: { reason: input.decided.reason, status: "returned" },
  });

  const submissionResult = await readSubmission(tx, input.record.slug);

  if (Result.isFailure(submissionResult)) {
    return Result.fail(submissionResult.failure);
  }

  return Result.map(toClearanceDetail(submissionResult.success), (clearance) =>
    toPlacementWriteOutcome(clearance, events)
  );
};

const clearClearanceDecisionTx = async (
  tx: TransactionClient,
  events: PlacementRecordedEvents,
  input: {
    actorId: bigint;
    decided: DecideClearanceInput;
    endsAt: Date;
    latestRevision: number;
    now: Date;
    record: SubmissionRecord;
    startsAt: Date;
  }
) => {
  const groups = revisionGroupsOf(input.record.documentSubmissionVersions);
  const latestGroup = groups.at(-1);
  const approvedVersion = latestGroup?.group.at(-1);
  await tx.documentSubmission.update({
    data: {
      approvedVersionId: approvedVersion?.id ?? null,
      reviewFeedback: null,
      reviewedAt: input.now,
      reviewedById: input.actorId,
      status: "approved",
    },
    where: { id: input.record.id },
  });

  const deployedAt =
    input.startsAt.getTime() <= input.now.getTime() ? input.now : null;

  await tx.placement.update({
    data: {
      deployedAt,
      officialCompletionDate: input.endsAt,
      officialStartDate: input.startsAt,
      status: "active",
      supervisorName: input.decided.supervisorName.trim(),
    },
    where: { id: input.record.placement.id },
  });

  if (input.record.placement.externalRequestId !== null) {
    await tx.externalPlacementRequest.update({
      data: {
        adviserReviewReason: null,
        decidedAt: input.now,
        reviewedByAdviserId: input.actorId,
        status: "confirmed",
      },
      where: { id: input.record.placement.externalRequestId },
    });
  }

  events.audits.push({
    action: "clearance.clear",
    actorId: input.decided.actor.userId,
    actorRole: input.decided.actor.role,
    metadata: {
      applicationId: input.record.placement.application?.slug ?? null,
      revision: input.latestRevision,
    },
    outcome: "done",
    targetId: input.record.slug,
    targetType: "document_submission",
  });
  recordStudentNotice(events, {
    relatedId: input.record.slug,
    relatedType: "document_submission",
    student: input.record.placement.student,
    template: studentNoticeTemplates.clearanceCleared,
    variables: { status: "cleared" },
  });

  const submissionResult = await readSubmission(tx, input.record.slug);

  if (Result.isFailure(submissionResult)) {
    return Result.fail(submissionResult.failure);
  }

  return Result.map(toClearanceDetail(submissionResult.success), (clearance) =>
    toPlacementWriteOutcome(clearance, events)
  );
};

const decideClearanceTx = async (
  tx: TransactionClient,
  input: DecideClearanceInput
) => {
  const events = createPlacementRecordedEvents();
  const recordResult = await readSubmission(tx, input.clearanceId);

  if (Result.isFailure(recordResult)) {
    return Result.fail(recordResult.failure);
  }

  const record = recordResult.success;

  if (!record.requirement.slug.startsWith("clearance-folder")) {
    throw notFoundError("clearance_folder");
  }

  const actorId = actorBigInt(input.actor);

  if (
    actorId === null ||
    record.placement.adviserId === null ||
    record.placement.adviserId !== actorId
  ) {
    throw notFoundError("clearance_folder");
  }

  if (record.status !== "submitted" && record.status !== "under_review") {
    throw conflictError("clearance_no_pending_copy");
  }

  const assignedResult = await adviserCoversPlacement(tx, {
    adviserId: actorId,
    programId: record.placement.programId,
    sectionId: record.placement.sectionId,
    termId: placementTermIdOf(record.placement),
  });

  if (Result.isFailure(assignedResult)) {
    return Result.fail(assignedResult.failure);
  }

  if (!assignedResult.success) {
    throw notFoundError("clearance_folder");
  }

  const latestRevision = latestRevisionOf(record);

  if (input.expectedRevision !== latestRevision) {
    throw conflictError("clearance_revision_newer", { latestRevision });
  }

  const startsAt = optionalDate(input.startsAt);
  const endsAt = optionalDate(input.endsAt);

  const problem = clearanceDecisionProblemReason({
    decision: input.decision,
    endsAt,
    reason: input.reason,
    startsAt,
    supervisorName: input.supervisorName,
  });

  if (problem !== null) {
    throw validationError(problem);
  }

  const now = new Date();

  if (input.decision === "return") {
    return await returnClearanceDecisionTx(tx, events, {
      actorId,
      decided: input,
      latestRevision,
      now,
      record,
    });
  }

  if (startsAt === null || endsAt === null) {
    throw validationError("clearance_dates_required");
  }

  return await clearClearanceDecisionTx(tx, events, {
    actorId,
    decided: input,
    endsAt,
    latestRevision,
    now,
    record,
    startsAt,
  });
};

const reassignAdviserTx = async (
  tx: TransactionClient,
  input: {
    actorId: string;
    actorRole: string;
    adviserId: string;
    placementId: string;
    reason: string;
  }
) => {
  const events = createPlacementRecordedEvents();
  const placementResult = await readPlacementBySlug(tx, input.placementId);

  if (Result.isFailure(placementResult)) {
    return Result.fail(placementResult.failure);
  }

  const placement = placementResult.success;
  const adviserId = requireBigInt(input.adviserId, "reassign_adviser_required");

  if (
    placement.status === "completed" ||
    placement.status === "cancelled" ||
    placement.status === "terminated"
  ) {
    throw conflictError("placement_not_active_move");
  }

  if (placement.adviserId === adviserId) {
    throw conflictError("placement_adviser_unchanged");
  }

  const adviserRow = await tx.user.findUnique({
    select: { id: true, name: true, role: true, status: true },
    where: { id: adviserId },
  });

  const adviserResult =
    adviserRow === null
      ? null
      : decodeRowResult(workflowAdviserRowSchema, adviserRow);

  if (adviserResult !== null && Result.isFailure(adviserResult)) {
    return Result.fail(adviserResult.failure);
  }

  const adviser = adviserResult === null ? null : adviserResult.success;

  const hasScopeAssignment = await adviserHasScopeAssignment(tx, {
    adviserId,
    programId: placement.programId,
    sectionId: placement.sectionId,
    termId: placement.enrollment?.termId ?? null,
  });

  if (
    adviser === null ||
    adviser.role !== "adviser" ||
    adviser.status !== "active" ||
    !hasScopeAssignment
  ) {
    throw validationError("adviser_scope_invalid");
  }

  const fromAdviserId =
    placement.adviserId === null ? null : String(placement.adviserId);

  await tx.placement.update({
    data: { adviserId },
    where: { id: placement.id },
  });
  events.audits.push({
    action: "placement.reassign",
    actorId: input.actorId,
    actorRole: input.actorRole,
    metadata: { fromAdviserId, toAdviserId: String(adviserId) },
    outcome: "done",
    reason: input.reason,
    targetId: placement.slug,
    targetType: "placement",
  });

  const status: "active" | "completed" | "ended" = placementStatusToDomain(
    placement.status
  );

  const minutesResult = await approvedMinutesFor(tx, placement);

  return minutesResult.pipe(
    Result.map((recordedMinutes) =>
      toPlacementWriteOutcome(
        {
          adviserId: String(adviserId),
          adviserName: adviser.name,
          companyName: placement.company.registeredName,
          hours: {
            recordedMinutes,
            targetMinutes: targetMinutesOf(placement),
          },
          id: placement.slug,
          programCode: placement.program.abbreviation,
          sectionCourseCode: placement.section?.generatedName ?? "",
          startedAt: (
            placement.officialStartDate ?? placement.confirmedAt
          ).toISOString(),
          status,
          studentName: placement.student.name,
        } satisfies PlacementOverview,
        events
      )
    )
  );
};

type WorkflowInput<K extends keyof PlacementWorkflowRepositoryContract> =
  Parameters<PlacementWorkflowRepositoryContract[K]>[0];

const listClearancesFor = async (
  client: TransactionClient,
  input: WorkflowInput<"listClearances">
) => {
  const actorId = actorBigInt(input.actor);
  let placementWhere: Prisma.PlacementWhereInput = {};

  if (input.actor.role === "adviser") {
    if (actorId === null) {
      placementWhere = { id: -1n };
    } else {
      const placementWhereResult = await adviserPlacementWhere(client, actorId);

      if (Result.isFailure(placementWhereResult)) {
        return Result.fail(placementWhereResult.failure);
      }

      placementWhere = placementWhereResult.success;
    }
  } else if (input.actor.role === "student") {
    placementWhere = actorId === null ? { id: -1n } : { studentId: actorId };
  }

  const where: Prisma.DocumentSubmissionWhereInput = {
    placement: placementWhere,
    requirement: { slug: { startsWith: "clearance-folder" } },
  };

  if (input.status === "cleared") {
    where.status = "approved";
  } else if (input.status === "pending") {
    where.status = {
      in: [
        "pending_submission",
        "submitted",
        "under_review",
        "needs_revision",
        "rejected",
      ],
    };
  } else if (input.status === "cancelled") {
    where.status = { in: [] };
  }

  const records = await client.documentSubmission.findMany({
    orderBy: { createdAt: "desc" },
    select: submissionSelect,
    where,
  });

  return Result.all(records.map(toClearanceRow));
};

const buildPrismaPlacementWorkflowRepository = (db: Database) =>
  ({
    decideClearance: (input) =>
      dbResultCall(
        "save_folder_check",
        async () => await decideClearanceTx(db, input)
      ),

    reassignAdviser: (input) =>
      dbResultCall(
        "reassign_adviser",
        async () => await reassignAdviserTx(db, input)
      ),

    requestClearance: (input) =>
      dbResultCall(
        "submit_folder",
        async () => await requestClearanceTx(db, input)
      ),

    listClearances: (input) =>
      dbResultCall(
        "read_folders",
        async () => await listClearancesFor(db, input)
      ),
  }) satisfies PlacementWorkflowRepositoryContract;

export const createPrismaPlacementWorkflowRepository = () =>
  repositoryOnActiveDatabase(buildPrismaPlacementWorkflowRepository);
