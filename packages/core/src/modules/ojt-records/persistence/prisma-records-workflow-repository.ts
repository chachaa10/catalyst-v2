import { createHash, randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { FileStorage } from "@core/modules/documents/documents.public";
import { studentNoticeTemplates } from "@core/modules/notifications/notifications.public";
import type { StudentNoticeInput } from "@core/modules/notifications/notifications.public";
import {
  ojtRecordsConflictError,
  ojtRecordsNotFoundError,
  ojtRecordsValidationError,
} from "@core/modules/ojt-records/application/ojt-records-errors";
import type { OjtRecordsValidationReason } from "@core/modules/ojt-records/application/ojt-records-errors";
import type { RecordedEvents } from "@core/modules/ojt-records/application/ports/recorded-events";
import { createRecordedEvents } from "@core/modules/ojt-records/application/ports/recorded-events";
import type {
  PlacementProgress,
  RecordsWorkflowRepositoryContract,
  WarReportRow,
} from "@core/modules/ojt-records/application/ports/records-workflow-repository";
import { WorkRecordsRepository } from "@core/modules/ojt-records/application/ports/work-records-repository";
import type {
  NarrativeDecision,
  WarDayInput,
  WarDecision,
} from "@core/modules/ojt-records/domain/records-workflow";
import {
  endOfWeek,
  hoursGate,
  weekMinutes,
  weekNumberFor,
} from "@core/modules/ojt-records/domain/records-workflow";
import {
  dateOnlyToUtc,
  manilaDateOnly,
  utcToDateOnly,
} from "@core/modules/ojt-records/domain/time-calendar";
import {
  decodeWarDayStatuses,
  decodeWarSummary,
  deriveWarDays,
  encodeWarSummary,
  warContentHash,
  normalizeWarWeek,
  warRestProblem,
} from "@core/modules/ojt-records/domain/war-report";
import { computePlacementCredit } from "@core/modules/ojt-records/domain/work-eligibility";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Option, Result, Schema } from "effect";

import {
  draftTimeRowSchema,
  existingWarRowSchema,
  hoursRowSchema,
  idRowSchema,
  idSlugRowSchema,
  slugRowSchema,
  versionNoRowSchema,
  warJournalRowSchema,
  warReportJournalRowSchema,
  warReportListRowSchema,
  warReportTimeRowSchema,
  warRowRecordSchema,
  weekStartDateRowSchema,
  weeklyOwnedRowSchema,
  workflowFileRowSchema,
  workflowPlacementRecordSchema,
  workflowSubmissionRecordSchema,
  workflowWeeklyRecordSchema,
} from "./ojt-records-row-schemas";
import { asOjtRecordsError } from "./persistence-errors";
import {
  assignedWarTemplateId,
  freshSignatureRequired,
  latestWarVersionFor,
  saveWarVersion,
  timeRecordRowOf,
} from "./prisma-war-repository";
import { assertRecordingAllowedOnDates } from "./work-record-guards";

type TransactionClient = DatabaseClient;

const decodeWeeklyRow = Schema.decodeUnknownResult(workflowWeeklyRecordSchema);
const conflictError = ojtRecordsConflictError;
const notFoundError = ojtRecordsNotFoundError;
const validationError = ojtRecordsValidationError;

type OjtRecordsDatabaseReason = Parameters<typeof asOjtRecordsError>[1];

const decode = <A>(
  reason: OjtRecordsDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asOjtRecordsError(cause, reason));

const dbResultCall = <A>(
  reason: OjtRecordsDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asOjtRecordsError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

const runOnClient = async <A>(
  client: DatabaseClient,
  run: (tx: DatabaseClient) => Promise<A>
) => await run(client);

const gateConflict = (targetMinutes: number | null) =>
  conflictError("gated_progress", {
    gate:
      targetMinutes === null || targetMinutes <= 0
        ? "hours_target_missing"
        : "hours_short",
  });

const requireBigInt = (value: string, reason: OjtRecordsValidationReason) => {
  const parsed = toBigIntId(value);

  if (parsed === null) {
    throw validationError(reason);
  }

  return parsed;
};

const actorBigInt = (actor: Actor) => toBigIntId(actor.userId);

const hasActiveAdviserAssignment = async (
  tx: TransactionClient,
  input: {
    adviserId: bigint;
    programId: bigint;
    sectionId: bigint | null;
    termId: bigint | null;
  }
) => {
  if (input.termId === null) {
    return false;
  }

  const row = await tx.adviserAssignment.findFirst({
    select: { id: true },
    where: {
      adviser: { archivedAt: null, role: "adviser", status: "active" },
      adviserId: input.adviserId,
      programId: input.programId,
      revokedAt: null,
      status: "active",
      term: { archivedAt: null },
      termId: input.termId,
      ...(input.sectionId === null
        ? { sectionId: null }
        : { OR: [{ sectionId: input.sectionId }, { sectionId: null }] }),
    },
  });

  return row !== null;
};

const activeAdviserPlacementWhere = async (
  tx: TransactionClient,
  adviserId: bigint
) => {
  const assignments = await tx.adviserAssignment.findMany({
    select: { programId: true, sectionId: true, termId: true },
    where: {
      adviser: { archivedAt: null, role: "adviser", status: "active" },
      adviserId,
      programId: { not: null },
      revokedAt: null,
      status: "active",
      term: { archivedAt: null },
    },
  });

  const scopes = assignments.flatMap((assignment) => {
    if (assignment.programId === null) {
      return [];
    }

    const scope: Prisma.PlacementWhereInput = {
      OR: [
        { enrollment: { termId: assignment.termId } },
        { section: { termId: assignment.termId } },
      ],
      programId: assignment.programId,
    };

    if (assignment.sectionId !== null) {
      scope.sectionId = assignment.sectionId;
    }

    return [scope];
  });

  if (scopes.length === 0) {
    return null;
  }

  return {
    adviserId,
    AND: [{ OR: scopes }],
  };
};

const placementWeekNumber = (input: {
  confirmedAt: Date;
  officialStartDate: Date | null;
  weekStartDate: Date;
}) =>
  weekNumberFor(
    input.officialStartDate ?? input.confirmedAt,
    input.weekStartDate
  );

const assertAssignedAdviser = async (
  tx: TransactionClient,
  actor: Actor,
  placement: {
    adviserId: bigint | null;
    enrollment: { readonly termId: bigint } | null;
    programId: bigint;
    sectionId: bigint | null;
  },
  reason: "report" | "signed_report"
) => {
  const actorId = actorBigInt(actor);

  if (
    actor.role !== "adviser" ||
    actorId === null ||
    placement.adviserId === null ||
    placement.adviserId !== actorId
  ) {
    throw notFoundError(reason);
  }

  const assigned = await hasActiveAdviserAssignment(tx, {
    adviserId: actorId,
    programId: placement.programId,
    sectionId: placement.sectionId,
    termId: placement.enrollment?.termId ?? null,
  });

  if (!assigned) {
    throw notFoundError(reason);
  }

  return actorId;
};

const dateOnly = (date: Date) =>
  new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );

const addMinutes = (date: Date, minutes: number) =>
  new Date(date.getTime() + minutes * 60_000);

const minutesOfDay = (date: Date) =>
  date.getUTCHours() * 60 + date.getUTCMinutes();

const computedMinutes = (row: {
  breakMinutes: number;
  timeIn: Date;
  timeOut: Date;
}) =>
  Math.max(
    0,
    Math.round((row.timeOut.getTime() - row.timeIn.getTime()) / 60_000) -
      row.breakMinutes
  );

const netOf = (row: {
  breakMinutes: number;
  renderedMinutes: number | null;
  timeIn: Date;
  timeOut: Date;
}) => row.renderedMinutes ?? computedMinutes(row);

const weekStartOf = (value: string | Date) => {
  const dateText =
    value instanceof Date ? utcToDateOnly(value) : value.slice(0, 10);

  const normalized = normalizeWarWeek(dateText) ?? dateText;

  return dateOnlyToUtc(normalized);
};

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
    throw validationError("file_choose_again");
  }

  const decoded = decodeRowResult(workflowFileRowSchema, file);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed(decoded.success);
};

const requireOwnedCleanFile = async (
  client: TransactionClient,
  input: { slug: string; uploaderId: bigint }
) => {
  const fileResult = await resolveFile(client, input.slug);

  if (Result.isFailure(fileResult)) {
    return Result.fail(fileResult.failure);
  }

  if (fileResult.success.uploadedById !== input.uploaderId) {
    throw validationError("file_not_owned");
  }

  if (fileResult.success.scanStatus !== "clean") {
    throw conflictError("file_not_ready_review");
  }

  return fileResult;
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
  section: { select: { generatedName: true, id: true } },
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

const approvedMinutesFor = async (
  client: TransactionClient,
  placement: PlacementRecord
) => {
  const rawRows = await client.timeRecord.findMany({
    select: { renderedMinutes: true, status: true },
    where: { placementId: placement.id, status: "approved" },
  });

  return Result.map(
    Result.all(rawRows.map((row) => decodeRowResult(hoursRowSchema, row))),
    (rows) =>
      placement.carryOverMinutes +
      rows.reduce((total, row) => total + (row.renderedMinutes ?? 0), 0)
  );
};

const targetMinutesOf = (placement: PlacementRecord) =>
  placement.requiredHoursSnapshot > 0
    ? placement.requiredHoursSnapshot * 60
    : null;

const activePlacementFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const placement = await client.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: placementCoreSelect,
    where: { status: "active", studentId },
  });

  if (placement === null) {
    throw conflictError("student_no_active_placement");
  }

  const decoded = decodeRowResult(workflowPlacementRecordSchema, placement);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed(decoded.success);
};

const recordStudentNotice = (
  events: RecordedEvents,
  input: {
    relatedId: string;
    relatedType: string;
    student: { email: string; id: bigint };
    template: StudentNoticeInput["template"];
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
  kind?: string | undefined;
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

const narrativeRequirementSlug = (placementSlug: string) =>
  `narrative-report-${placementSlug}`;

const appendVersions = async (
  client: TransactionClient,
  input: {
    files: { fileId: bigint; kind?: string | undefined }[];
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

  let baseVersion = 0;

  if (latest !== null) {
    const decoded = decodeRowResult(versionNoRowSchema, latest);

    if (Result.isFailure(decoded)) {
      return Result.fail(decoded.failure);
    }

    baseVersion = decoded.success.versionNo;
  }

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

  return Result.succeed(null);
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

const readSubmission = async (client: TransactionClient, slug: string) => {
  const record = await client.documentSubmission.findUnique({
    select: submissionSelect,
    where: { slug },
  });

  if (record === null) {
    throw notFoundError("submission");
  }

  const decoded = decodeRowResult(workflowSubmissionRecordSchema, record);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed(decoded.success);
};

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

  if (record === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(workflowSubmissionRecordSchema, record);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed(decoded.success);
};

const narrativeStatusOf: (
  status: string
) => "accepted" | "in_review" | "returned" = (status) => {
  if (status === "approved") {
    return "accepted";
  }

  if (status === "needs_revision" || status === "rejected") {
    return "returned";
  }

  return "in_review";
};

const toNarrativeRow = (
  recordInput: SubmissionRecord,
  approvedMinutes: number
) =>
  Result.map(
    decodeRowResult(workflowSubmissionRecordSchema, recordInput),
    (record) => {
      const status: "accepted" | "in_review" | "returned" = narrativeStatusOf(
        record.status
      );

      const latest = Math.max(
        0,
        ...record.documentSubmissionVersions.map((version) => version.versionNo)
      );

      const accepted = status === "accepted";

      return {
        decidedAt: record.reviewedAt?.toISOString() ?? null,
        documentId: record.documentSubmissionVersions.at(-1)?.file.slug ?? "",
        id: record.slug,
        recordedMinutes: accepted ? approvedMinutes : null,
        returnReason: status === "returned" ? record.reviewFeedback : null,
        revision: latest,
        status,
        submittedAt: (record.submittedAt ?? record.createdAt).toISOString(),
        targetMinutes: accepted ? targetMinutesOf(record.placement) : null,
      };
    }
  );

const warStatusOf: (status: string) => "in_review" | "recorded" | "returned" = (
  status
) => {
  if (status === "approved") {
    return "recorded";
  }

  if (status === "needs_revision" || status === "rejected") {
    return "returned";
  }

  return "in_review";
};

const warRowOf = (input: {
  revision?: number;
  minutes: number | null;
  placementId: string;
  record: {
    versions: readonly { readonly revision: number }[];
    reviewFeedback: string | null;
    reviewedAt: Date | null;
    slug: string;
    status: string;
    submittedAt: Date | null;
    supportingFile: FileRecord | null;
    weekStartDate: Date;
  };
  studentName: string;
  weekNumber: number;
}) =>
  Result.map(
    Schema.decodeUnknownResult(warRowRecordSchema)(input.record),
    (record) => {
      const status: "recorded" | "returned" | "in_review" = warStatusOf(
        record.status
      );

      return {
        contentSha256: record.supportingFile?.checksumSha256 ?? "",
        decidedAt: record.reviewedAt?.toISOString() ?? null,
        documentId: record.supportingFile?.slug ?? "",
        id: record.slug,
        placementId: input.placementId,
        recordedMinutes: status === "recorded" ? input.minutes : null,
        reportId: record.slug,
        returnReason: status === "returned" ? record.reviewFeedback : null,
        revision: input.revision ?? input.record.versions[0]?.revision ?? 1,
        status,
        studentName: input.studentName,
        submittedAt: (record.submittedAt ?? new Date()).toISOString(),
        weekNumber: input.weekNumber,
        weekStart: record.weekStartDate.toISOString(),
      };
    }
  );

const weeklySelect = {
  versions: {
    orderBy: { revision: "desc" },
    select: { revision: true },
    take: 1,
  },
  dayStatuses: true,
  id: true,
  placement: {
    select: {
      adviserId: true,
      confirmedAt: true,
      enrollment: { select: { termId: true } },
      id: true,
      officialStartDate: true,
      programId: true,
      sectionId: true,
      slug: true,
      student: { select: { email: true, id: true, name: true } },
    },
  },
  reviewFeedback: true,
  reviewedAt: true,
  reviewedById: true,
  slug: true,
  status: true,
  submittedAt: true,
  supportingFile: { select: fileSelect },
  updatedAt: true,
  weekEndDate: true,
  weekStartDate: true,
} as const;

const weekMinutesIn = async (
  client: TransactionClient,
  input: { placementId: bigint; weekEnd: Date; weekStart: Date }
) => {
  const rawRows = await client.timeRecord.findMany({
    select: {
      breakMinutes: true,
      renderedMinutes: true,
      timeIn: true,
      timeOut: true,
    },
    where: {
      placementId: input.placementId,
      status: "approved",
      workDate: { gte: input.weekStart, lte: input.weekEnd },
    },
  });

  return Result.map(
    Result.all(rawRows.map((row) => decodeRowResult(draftTimeRowSchema, row))),
    (rows) => rows.reduce((total, row) => total + netOf(row), 0)
  );
};

const plannedWeekMinutesIn = async (
  client: TransactionClient,
  input: { placementId: bigint; weekEnd: Date; weekStart: Date }
) => {
  const rawRows = await client.timeRecord.findMany({
    select: {
      breakMinutes: true,
      renderedMinutes: true,
      timeIn: true,
      timeOut: true,
    },
    where: {
      placementId: input.placementId,
      status: { in: ["approved", "draft", "needs_revision", "submitted"] },
      workDate: { gte: input.weekStart, lte: input.weekEnd },
    },
  });

  return Result.map(
    Result.all(rawRows.map((row) => decodeRowResult(draftTimeRowSchema, row))),
    (rows) => rows.reduce((total, row) => total + netOf(row), 0)
  );
};

const dayTimes = (day: WarDayInput) => {
  const base = dateOnly(new Date(day.workDate));
  const [first] = day.ranges;

  if (first !== undefined) {
    const rangeMinutes = day.ranges.reduce(
      (total, range) => total + (range.endMinute - range.startMinute),
      0
    );

    return {
      breakMinutes: Math.max(0, rangeMinutes - day.netMinutes),
      timeIn: addMinutes(base, first.startMinute),
      timeOut: addMinutes(base, first.endMinute),
    };
  }

  return {
    breakMinutes: 0,
    timeIn: base,
    timeOut: addMinutes(base, day.netMinutes),
  };
};

interface DecideNarrativeInput {
  actor: Actor;
  decision: NarrativeDecision;
  reason: string;
  submissionId: string;
}

const decideNarrativeTx = async (
  tx: TransactionClient,
  input: DecideNarrativeInput,
  events: RecordedEvents
) => {
  const recordResult = await readSubmission(tx, input.submissionId);

  if (Result.isFailure(recordResult)) {
    return Result.fail(recordResult.failure);
  }

  const record = recordResult.success;

  if (!record.requirement.slug.startsWith("narrative-report")) {
    throw notFoundError("report");
  }

  const actorId = await assertAssignedAdviser(
    tx,
    input.actor,
    record.placement,
    "report"
  );

  if (record.status !== "submitted" && record.status !== "under_review") {
    throw conflictError("report_holds_decision");
  }

  const { placement } = record;
  const now = new Date();

  const review = await tx.placement.findUniqueOrThrow({
    where: { id: placement.id },
    select: { narrativePrecheck: true, narrativeRecordedAt: true },
  });

  if (
    placement.status !== "active" ||
    review.narrativeRecordedAt !== null ||
    (review.narrativePrecheck === "disabled" && input.decision === "accept")
  ) {
    throw conflictError("report_holds_decision");
  }

  await tx.narrativeReview.create({
    data: {
      placementId: placement.id,
      adviserId: actorId,
      action: input.decision,
      revision: latestRevisionOf(record),
      feedback: input.reason || null,
      reviewedAt: now,
    },
  });

  if (input.decision === "return") {
    await tx.documentSubmission.update({
      data: {
        reviewFeedback: input.reason,
        reviewedAt: now,
        reviewedById: actorId,
        status: "needs_revision",
      },
      where: { id: record.id },
    });
    events.audits.push({
      action: "narrative.return",
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      metadata: { revision: latestRevisionOf(record) },
      outcome: "done",
      reason: input.reason,
      targetId: record.slug,
      targetType: "document_submission",
    });
    recordStudentNotice(events, {
      relatedId: record.slug,
      relatedType: "document_submission",
      student: placement.student,
      template: studentNoticeTemplates.narrativeReturned,
      variables: { reason: input.reason, status: "returned" },
    });

    const updatedResult = await readSubmission(tx, record.slug);

    if (Result.isFailure(updatedResult)) {
      return Result.fail(updatedResult.failure);
    }

    return toNarrativeRow(updatedResult.success, 0);
  }

  const recordedMinutesResult = await approvedMinutesFor(tx, placement);

  if (Result.isFailure(recordedMinutesResult)) {
    return Result.fail(recordedMinutesResult.failure);
  }

  const recordedMinutes = recordedMinutesResult.success;
  const targetMinutes = targetMinutesOf(placement);
  const gate = hoursGate({ recordedMinutes, targetMinutes });

  if (!gate.open) {
    throw gateConflict(targetMinutes);
  }

  if (placement.status !== "active") {
    throw conflictError("report_not_active");
  }

  const latestVersion = record.documentSubmissionVersions.at(-1);

  await tx.documentSubmission.update({
    data: {
      approvedVersionId: latestVersion?.id ?? null,
      reviewFeedback: null,
      reviewedAt: now,
      reviewedById: actorId,
      status: "approved",
    },
    where: { id: record.id },
  });
  await tx.placement.update({
    data: { narrativePrecheckedAt: now },
    where: { id: placement.id },
  });
  events.audits.push({
    action: "narrative.accept",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: { recordedMinutes, targetMinutes },
    outcome: "done",
    targetId: record.slug,
    targetType: "document_submission",
  });
  recordStudentNotice(events, {
    relatedId: record.slug,
    relatedType: "document_submission",
    student: placement.student,
    template: studentNoticeTemplates.narrativeChecked,
    variables: { status: "accepted" },
  });

  const updatedResult = await readSubmission(tx, record.slug);

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  return toNarrativeRow(updatedResult.success, recordedMinutes);
};

interface DecideWarInput {
  actor: Actor;
  decision: WarDecision;
  reason: string;
  recordedMinutes: number | null;
  submissionId: string;
}

type WorkflowWeeklyRecord = Schema.Schema.Type<
  typeof workflowWeeklyRecordSchema
>;

const warRestViolation = async (
  tx: TransactionClient,
  record: WorkflowWeeklyRecord,
  now: Date
) => {
  const statuses = decodeWarDayStatuses(record.dayStatuses) ?? {};

  const effectiveStart =
    record.placement.officialStartDate === null
      ? manilaDateOnly(record.placement.confirmedAt)
      : utcToDateOnly(record.placement.officialStartDate);

  const workedRows = await tx.timeRecord.findMany({
    select: { workDate: true },
    where: {
      placementId: record.placement.id,
      status: { not: "voided" },
      workDate: {
        gte: record.weekStartDate,
        lte: record.weekEndDate,
      },
    },
  });

  return warRestProblem({
    officialStartDate: effectiveStart,
    statuses,
    upperDate: manilaDateOnly(now),
    weekEnd: utcToDateOnly(record.weekEndDate),
    weekStart: utcToDateOnly(record.weekStartDate),
    workedDates: workedRows.map((row) => utcToDateOnly(row.workDate)),
  });
};

const returnWarTx = async (
  tx: TransactionClient,
  input: {
    actor: Actor;
    now: Date;
    reason: string;
    record: WorkflowWeeklyRecord;
  },
  events: RecordedEvents
) => {
  const actorId = actorBigInt(input.actor);
  const placementId = input.record.placement.id;

  await tx.weeklyReport.update({
    data: {
      reviewFeedback: input.reason,
      reviewedAt: input.now,
      reviewedById: actorId,
      status: "needs_revision",
    },
    where: { id: input.record.id },
  });
  await tx.timeRecord.updateMany({
    data: {
      reviewReason: input.reason,
      reviewedAt: input.now,
      reviewedById: actorId,
      status: "needs_revision",
    },
    where: {
      placementId,
      status: { in: ["draft", "needs_revision", "submitted"] },
      workDate: {
        gte: input.record.weekStartDate,
        lte: input.record.weekEndDate,
      },
    },
  });
  events.audits.push({
    action: "weekly_report.return",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: { revision: input.record.versions[0]?.revision ?? 1 },
    outcome: "done",
    reason: input.reason,
    targetId: input.record.slug,
    targetType: "weekly_report",
  });
  recordStudentNotice(events, {
    relatedId: input.record.slug,
    relatedType: "weekly_report",
    student: input.record.placement.student,
    template: studentNoticeTemplates.warReturned,
    variables: {
      reason: input.reason,
      status: "returned",
      week: String(
        placementWeekNumber({
          confirmedAt: input.record.placement.confirmedAt,
          officialStartDate: input.record.placement.officialStartDate,
          weekStartDate: input.record.weekStartDate,
        })
      ),
    },
  });
};

const deployPlacementTx = async (
  tx: TransactionClient,
  input: { now: Date; record: WorkflowWeeklyRecord }
) => {
  const placementId = input.record.placement.id;

  const current = await tx.placement.findUnique({
    select: {
      deployedAt: true,
      officialStartDate: true,
      status: true,
    },
    where: { id: placementId },
  });

  if (current === null) {
    return;
  }

  let { officialStartDate } = current;

  if (officialStartDate === null) {
    const firstDuty = await tx.timeRecord.findFirst({
      orderBy: [{ workDate: "asc" }, { timeIn: "asc" }],
      select: { workDate: true },
      where: {
        placementId,
        status: "approved",
        workDate: {
          gte: input.record.weekStartDate,
          lte: input.record.weekEndDate,
        },
      },
    });

    officialStartDate = firstDuty?.workDate ?? input.record.weekStartDate;
  }

  const status =
    current.status === "pending_requirements" ||
    current.status === "pending_deployment"
      ? "active"
      : current.status;

  const data: Prisma.PlacementUncheckedUpdateInput = {};

  if (current.deployedAt === null) {
    data.deployedAt = input.now;
  }

  if (current.officialStartDate === null) {
    data.officialStartDate = officialStartDate;
  }

  if (status !== current.status) {
    data.status = status;
  }

  await tx.placement.update({
    data,
    where: { id: placementId },
  });
};

const approveWarTx = async (
  tx: TransactionClient,
  input: { actor: Actor; now: Date; record: WorkflowWeeklyRecord }
) => {
  const actorId = actorBigInt(input.actor);
  const placementId = input.record.placement.id;

  await tx.weeklyReport.update({
    data: {
      reviewFeedback: null,
      reviewedAt: input.now,
      reviewedById: actorId,
      status: "approved",
    },
    where: { id: input.record.id },
  });
  await tx.timeRecord.updateMany({
    data: { reviewedAt: input.now, reviewedById: actorId, status: "approved" },
    where: {
      placementId,
      status: { in: ["draft", "needs_revision", "submitted"] },
      workDate: {
        gte: input.record.weekStartDate,
        lte: input.record.weekEndDate,
      },
    },
  });
  await deployPlacementTx(tx, { now: input.now, record: input.record });
};

const checkPrintedTotalTx = async (
  tx: TransactionClient,
  input: {
    decision: WarDecision;
    recordedMinutes: number | null;
    record: WorkflowWeeklyRecord;
  }
) => {
  if (input.decision !== "record" || input.recordedMinutes === null) {
    return Result.succeed(undefined);
  }

  const plannedMinutes = await plannedWeekMinutesIn(tx, {
    placementId: input.record.placement.id,
    weekEnd: input.record.weekEndDate,
    weekStart: input.record.weekStartDate,
  });

  if (Result.isFailure(plannedMinutes)) {
    return plannedMinutes;
  }

  if (plannedMinutes.success !== input.recordedMinutes) {
    throw conflictError("war_printed_total_mismatch", {
      recordedMinutes: plannedMinutes.success,
    });
  }

  return Result.succeed(undefined);
};

const decideWarTx = async (
  tx: TransactionClient,
  input: DecideWarInput,
  events: RecordedEvents
) => {
  const recordRow = await tx.weeklyReport.findUnique({
    select: weeklySelect,
    where: { slug: input.submissionId },
  });

  if (recordRow === null) {
    throw notFoundError("signed_report");
  }

  const decoded = decodeWeeklyRow(recordRow);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const record = decoded.success;

  await assertAssignedAdviser(
    tx,
    input.actor,
    record.placement,
    "signed_report"
  );

  if (record.status === "approved") {
    throw conflictError("report_already_counts");
  }

  if (record.status !== "submitted") {
    throw conflictError("report_not_under_review");
  }

  const now = new Date();
  const placementId = record.placement.id;

  const restProblem =
    input.decision === "record"
      ? await warRestViolation(tx, record, now)
      : null;

  if (restProblem !== null && input.reason.trim().length < 5) {
    throw conflictError(restProblem, { status: "rest_day_required" });
  }

  const totalCheck = await checkPrintedTotalTx(tx, {
    decision: input.decision,
    recordedMinutes: input.recordedMinutes,
    record,
  });

  if (Result.isFailure(totalCheck)) {
    return Result.fail(totalCheck.failure);
  }

  await (input.decision === "return"
    ? returnWarTx(
        tx,
        { actor: input.actor, now, reason: input.reason, record },
        events
      )
    : approveWarTx(tx, { actor: input.actor, now, record }));

  const updatedDecoded = decodeWeeklyRow(
    await tx.weeklyReport.findUniqueOrThrow({
      select: weeklySelect,
      where: { id: record.id },
    })
  );

  if (Result.isFailure(updatedDecoded)) {
    return Result.fail(updatedDecoded.failure);
  }

  const updated = updatedDecoded.success;

  const minutesResult = await weekMinutesIn(tx, {
    placementId,
    weekEnd: updated.weekEndDate,
    weekStart: updated.weekStartDate,
  });

  if (Result.isFailure(minutesResult)) {
    return Result.fail(minutesResult.failure);
  }

  const weekNumber = placementWeekNumber({
    confirmedAt: record.placement.confirmedAt,
    officialStartDate: record.placement.officialStartDate,
    weekStartDate: record.weekStartDate,
  });

  if (input.decision === "record") {
    events.audits.push({
      action: "weekly_report.record",
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      metadata: { recordedMinutes: minutesResult.success },
      outcome: "done",
      targetId: record.slug,
      targetType: "weekly_report",
    });
    recordStudentNotice(events, {
      relatedId: record.slug,
      relatedType: "weekly_report",
      student: record.placement.student,
      template: studentNoticeTemplates.warRecorded,
      variables: {
        minutes: String(minutesResult.success),
        status: "recorded",
        week: String(weekNumber),
      },
    });
  }

  return warRowOf({
    minutes: minutesResult.success,
    placementId: record.placement.slug,
    record: updated,
    studentName: record.placement.student.name,
    weekNumber,
  });
};

const guardedDraftSummary = async (
  tx: TransactionClient,
  input: WorkflowInput<"saveWarDraft">,
  placementId: bigint,
  weekStart: Date
) => {
  await assertRecordingAllowedOnDates(tx, {
    dates:
      input.days.length > 0
        ? input.days.map((day) => utcToDateOnly(new Date(day.workDate)))
        : [utcToDateOnly(weekStart)],
    placementId,
  });

  return encodeWarSummary(
    Object.fromEntries(
      input.days.map((day) => [
        utcToDateOnly(new Date(day.workDate)),
        day.accomplishments,
      ])
    )
  );
};

const saveWarDraftTx = async (
  tx: TransactionClient,
  input: WorkflowInput<"saveWarDraft">,
  events: RecordedEvents
) => {
  const studentId = requireBigInt(input.actorId, "student_record_missing");

  const placementResult = await activePlacementFor(tx, studentId);

  if (Result.isFailure(placementResult)) {
    return Result.fail(placementResult.failure);
  }

  const placement = placementResult.success;
  const weekStart = weekStartOf(input.weekStart);
  const weekEnd = endOfWeek(weekStart);

  const summary = await guardedDraftSummary(tx, input, placement.id, weekStart);

  const overlapRow = await tx.weeklyReport.findFirst({
    select: { weekStartDate: true },
    where: {
      placementId: placement.id,
      weekEndDate: { gte: weekStart },
      weekStartDate: { lte: weekEnd },
    },
  });

  const overlapDecoded =
    overlapRow === null
      ? Result.succeed(null)
      : decodeRowResult(weekStartDateRowSchema, overlapRow);

  if (Result.isFailure(overlapDecoded)) {
    return Result.fail(overlapDecoded.failure);
  }

  if (
    overlapDecoded.success !== null &&
    overlapDecoded.success.weekStartDate.getTime() !== weekStart.getTime()
  ) {
    throw conflictError("report_week_overlaps");
  }

  const [existingRow, lockedRow] = await Promise.all([
    tx.weeklyReport.findUnique({
      select: { id: true, slug: true, status: true },
      where: {
        placementId_weekStartDate: {
          placementId: placement.id,
          weekStartDate: weekStart,
        },
      },
    }),
    tx.timeRecord.findFirst({
      select: { id: true },
      where: {
        placementId: placement.id,
        status: { in: ["submitted", "approved", "rejected"] },
        workDate: { gte: weekStart, lte: weekEnd },
      },
    }),
  ]);

  const rowsDecoded = Result.all({
    existing:
      existingRow === null
        ? Result.succeed(null)
        : decodeRowResult(weeklyOwnedRowSchema, existingRow),
    locked:
      lockedRow === null
        ? Result.succeed(null)
        : decodeRowResult(idRowSchema, lockedRow),
  });

  if (Result.isFailure(rowsDecoded)) {
    return Result.fail(rowsDecoded.failure);
  }

  const { existing, locked } = rowsDecoded.success;

  if (existing?.status === "submitted") {
    throw conflictError("signed_copy_adviser_holds");
  }

  if (existing?.status === "approved") {
    throw conflictError("report_already_counts");
  }

  if (locked !== null) {
    throw conflictError("signed_copy_on_file");
  }

  const weeklyRow =
    existing === null
      ? await tx.weeklyReport.create({
          data: {
            placementId: placement.id,
            slug: randomUUID(),
            status: "draft",
            studentId,
            summary,
            weekEndDate: weekEnd,
            weekStartDate: weekStart,
          },
          select: { id: true, slug: true },
        })
      : await tx.weeklyReport.update({
          data: { status: "draft", summary, weekEndDate: weekEnd },
          select: { id: true, slug: true },
          where: { id: existing.id },
        });

  const weeklyDecoded = decodeRowResult(idSlugRowSchema, weeklyRow);

  if (Result.isFailure(weeklyDecoded)) {
    return Result.fail(weeklyDecoded.failure);
  }

  const weekly = weeklyDecoded.success;

  await tx.timeRecord.deleteMany({
    where: {
      placementId: placement.id,
      status: { in: ["draft", "needs_revision"] },
      workDate: { gte: weekStart, lte: weekEnd },
    },
  });

  const createdDayResults = await Promise.all(
    input.days.map(async (day) => {
      const workDate = dateOnly(new Date(day.workDate));

      const journalRow = await tx.dailyJournal.upsert({
        create: {
          accomplishments: day.accomplishments.trim(),
          journalDate: workDate,
          placementId: placement.id,
          slug: randomUUID(),
          status: "saved",
          studentId,
        },
        select: { id: true },
        update: {
          accomplishments: day.accomplishments.trim(),
          status: "saved",
        },
        where: {
          placementId_journalDate: {
            journalDate: workDate,
            placementId: placement.id,
          },
        },
      });

      const journalDecoded = decodeRowResult(idRowSchema, journalRow);

      if (Result.isFailure(journalDecoded)) {
        return Result.fail(journalDecoded.failure);
      }

      const journal = journalDecoded.success;

      const times = dayTimes(day);

      const createdRow = await tx.timeRecord.create({
        data: {
          breakMinutes: times.breakMinutes,
          journalId: journal.id,
          placementId: placement.id,
          renderedMinutes: day.netMinutes,
          slug: randomUUID(),
          status: "draft",
          studentId,
          timeIn: times.timeIn,
          timeOut: times.timeOut,
          workDate,
        },
        select: { slug: true },
      });

      const createdDecoded = decodeRowResult(slugRowSchema, createdRow);

      if (Result.isFailure(createdDecoded)) {
        return Result.fail(createdDecoded.failure);
      }

      return Result.succeed({
        id: createdDecoded.success.slug,
        workDate: day.workDate,
      });
    })
  );

  const createdDaysResult = Result.all(createdDayResults);

  if (Result.isFailure(createdDaysResult)) {
    return Result.fail(createdDaysResult.failure);
  }

  const createdDays = createdDaysResult.success;

  events.audits.push({
    action: "weekly_report.draft",
    actorId: input.actorId,
    actorRole: "student",
    metadata: {
      dayCount: input.days.length,
      weekStart: weekStart.toISOString(),
      weeklyMinutes: weekMinutes(input.days),
    },
    outcome: "done",
    targetId: weekly.slug,
    targetType: "weekly_report",
  });

  return Result.succeed({
    days: input.days.map((day, index) => ({
      ...day,
      id: createdDays[index]?.id ?? day.workDate,
    })),
    draftUpdatedAt: new Date().toISOString(),
    weekEnd: weekEnd.toISOString(),
    weekNumber: weekNumberFor(
      placement.officialStartDate ?? placement.confirmedAt,
      weekStart
    ),
    weekStart: weekStart.toISOString(),
    weeklyMinutes: weekMinutes(input.days),
  } satisfies WarReportRow);
};

const reconcileSignedFile = async (
  tx: TransactionClient,
  file: { checksumSha256: string | null; id: bigint },
  contentSha256: string
) => {
  if (file.checksumSha256 !== null && file.checksumSha256 !== contentSha256) {
    throw validationError("hash_mismatch");
  }

  if (file.checksumSha256 === null) {
    await tx.file.update({
      data: { checksumSha256: contentSha256 },
      where: { id: file.id },
    });
  }
};

const verifiedSha256Of = (file: {
  mimeType: string;
  originalFilename: string;
  storageKey: string;
}) =>
  Effect.gen(function* verifiedSha256OfEffect() {
    const storage = yield* Effect.serviceOption(FileStorage);

    if (Option.isNone(storage)) {
      return yield* validationError("hash_mismatch");
    }

    const link = yield* storage.value
      .downloadLink({
        contentType: file.mimeType,
        expiresInSeconds: 60,
        fileName: file.originalFilename,
        inline: false,
        key: file.storageKey,
      })
      .pipe(Effect.mapError(() => validationError("hash_mismatch")));

    const bytes = yield* Effect.tryPromise({
      catch: () => validationError("hash_mismatch"),
      try: async () => {
        const response = await fetch(link);

        if (!response.ok) {
          throw new Error("Could not read the stored file.");
        }

        return new Uint8Array(await response.arrayBuffer());
      },
    });

    return createHash("sha256").update(bytes).digest("hex");
  });

const signedWarRows = async (
  tx: TransactionClient,
  placementId: bigint,
  checksum: string,
  weekStart: Date,
  weekEnd: Date
) => {
  const [duplicateRow, overlapRow, existingRow] = await Promise.all([
    tx.weeklyReport.findFirst({
      orderBy: { submittedAt: "desc" },
      select: weeklySelect,
      where: {
        placementId,
        supportingFile: {
          checksumSha256: checksum,
        },
      },
    }),
    tx.weeklyReport.findFirst({
      select: { weekStartDate: true },
      where: {
        placementId,
        weekEndDate: { gte: weekStart },
        weekStartDate: { lte: weekEnd },
      },
    }),
    tx.weeklyReport.findUnique({
      select: { id: true, status: true, summary: true, dayStatuses: true },
      where: {
        placementId_weekStartDate: {
          placementId,
          weekStartDate: weekStart,
        },
      },
    }),
  ]);

  return Result.all({
    duplicate:
      duplicateRow === null
        ? Result.succeed(null)
        : decodeWeeklyRow(duplicateRow),
    overlap:
      overlapRow === null
        ? Result.succeed(null)
        : decodeRowResult(weekStartDateRowSchema, overlapRow),
    existing:
      existingRow === null
        ? Result.succeed(null)
        : decodeRowResult(existingWarRowSchema, existingRow),
  });
};

const prepareSignedWarVersion = async (
  tx: TransactionClient,
  input: WorkflowInput<"submitSignedWar">,
  placement: Schema.Schema.Type<typeof workflowPlacementRecordSchema>,
  existing: Schema.Schema.Type<typeof existingWarRowSchema> | null,
  weekStart: Date,
  weekEnd: Date
) => {
  const timeRows = await tx.timeRecord.findMany({
    select: {
      breakMinutes: true,
      renderedMinutes: true,
      slug: true,
      status: true,
      timeIn: true,
      timeOut: true,
      workDate: true,
    },
    where: {
      placementId: placement.id,
      status: { not: "voided" },
      workDate: { gte: weekStart, lte: weekEnd },
    },
  });

  const records = Result.all(timeRows.map(timeRecordRowOf));

  if (Result.isFailure(records)) {
    return Result.fail(records.failure);
  }

  const start = utcToDateOnly(weekStart);
  await assertRecordingAllowedOnDates(tx, {
    dates:
      records.success.length > 0
        ? records.success.map((row) => row.workDate)
        : [start],
    placementId: placement.id,
  });
  const summary = existing?.summary ?? "";

  const snapshot = {
    accomplishments: decodeWarSummary(summary).accomplishments,
    dayStatuses: decodeWarDayStatuses(existing?.dayStatuses) ?? {},
    days: deriveWarDays(start, records.success),
    placementId: placement.slug,
    studentId: input.actorId,
    weekEnd: utcToDateOnly(weekEnd),
    weekStart: start,
  };

  const contentHash = warContentHash(snapshot);
  const version = await latestWarVersionFor(tx, existing?.id ?? null);

  if (Result.isFailure(version)) {
    return Result.fail(version.failure);
  }

  const latestVersion = version.success;
  const unchangedContent = latestVersion?.contentSha256 === contentHash;

  if (
    freshSignatureRequired({
      inputChecksum: input.contentSha256,
      latestVersion,
      unchangedContent,
    })
  ) {
    throw validationError("hash_mismatch");
  }

  const template = await assignedWarTemplateId(tx, placement);

  if (Result.isFailure(template)) {
    return Result.fail(template.failure);
  }

  const revision = (latestVersion?.revision ?? 0) + (unchangedContent ? 0 : 1);

  return Result.succeed({
    contentHash,
    latestVersion,
    revision,
    snapshot,
    summary,
    requirementTemplateId: template.success,
    unchangedContent,
  });
};

const submitSignedWarTx = async (
  tx: TransactionClient,
  input: WorkflowInput<"submitSignedWar">,
  events: RecordedEvents
) => {
  const studentId = requireBigInt(input.actorId, "student_record_missing");

  const [placementResult, fileResult] = await Promise.all([
    activePlacementFor(tx, studentId),
    requireOwnedCleanFile(tx, {
      slug: input.documentId,
      uploaderId: studentId,
    }),
  ]);

  const initial = Result.all({
    placement: placementResult,
    file: fileResult,
  });

  if (Result.isFailure(initial)) {
    return Result.fail(initial.failure);
  }

  const { placement, file } = initial.success;

  await reconcileSignedFile(tx, file, input.contentSha256);

  const weekStart = weekStartOf(input.weekStart);
  const weekEnd = endOfWeek(weekStart);

  const rowsDecoded = await signedWarRows(
    tx,
    placement.id,
    input.contentSha256,
    weekStart,
    weekEnd
  );

  if (Result.isFailure(rowsDecoded)) {
    return Result.fail(rowsDecoded.failure);
  }

  const { duplicate, overlap, existing } = rowsDecoded.success;

  if (duplicate !== null) {
    if (duplicate.weekStartDate.getTime() !== weekStart.getTime()) {
      throw conflictError("signed_report_already_on_file");
    }

    if (duplicate.status === "submitted" || duplicate.status === "approved") {
      return warRowOf({
        minutes: null,
        placementId: duplicate.placement.slug,
        record: duplicate,
        studentName: placement.student.name,
        weekNumber: placementWeekNumber({
          confirmedAt: duplicate.placement.confirmedAt,
          officialStartDate: duplicate.placement.officialStartDate,
          weekStartDate: duplicate.weekStartDate,
        }),
      });
    }
  }

  if (
    overlap !== null &&
    overlap.weekStartDate.getTime() !== weekStart.getTime()
  ) {
    throw conflictError("report_week_overlaps");
  }

  if (existing?.status === "approved") {
    throw conflictError("report_already_counts");
  }

  if (existing?.status === "submitted") {
    throw conflictError("signed_copy_adviser_holds");
  }

  const prepared = await prepareSignedWarVersion(
    tx,
    input,
    placement,
    existing,
    weekStart,
    weekEnd
  );

  if (Result.isFailure(prepared)) {
    return Result.fail(prepared.failure);
  }

  const {
    contentHash,
    latestVersion,
    revision,
    snapshot,
    summary,
    requirementTemplateId,
    unchangedContent,
  } = prepared.success;

  const now = new Date();

  const weeklyRow =
    existing === null
      ? await tx.weeklyReport.create({
          data: {
            placementId: placement.id,
            slug: randomUUID(),
            status: "submitted",
            studentId,
            submittedAt: now,
            summary: "",
            supportingFileId: file.id,
            weekEndDate: weekEnd,
            weekStartDate: weekStart,
          },
          select: weeklySelect,
        })
      : await tx.weeklyReport.update({
          data: {
            reviewFeedback: null,
            reviewedAt: null,
            reviewedById: null,
            status: "submitted",
            submittedAt: now,
            supportingFileId: file.id,
          },
          select: weeklySelect,
          where: { id: existing.id },
        });

  const weeklyDecoded = decodeWeeklyRow(weeklyRow);

  if (Result.isFailure(weeklyDecoded)) {
    return Result.fail(weeklyDecoded.failure);
  }

  const weekly = weeklyDecoded.success;

  await saveWarVersion(tx, {
    actorId: studentId,
    createdFileId: file.id,
    latestVersion,
    now,
    requirementTemplateId,
    revision,
    savedReportId: weekly.id,
    submit: {
      contentHash,
      dayStatuses: snapshot.dayStatuses,
      structuredSnapshot: { ...snapshot, contentHash },
      summary,
    },
    unchangedContent,
  });

  events.audits.push({
    action: "weekly_report.submit",
    actorId: input.actorId,
    actorRole: "student",
    metadata: {
      contentSha256: input.contentSha256,
      contentHash,
      revision,
      unchangedContent,
      weekStart: weekStart.toISOString(),
    },
    outcome: "done",
    targetId: weekly.slug,
    targetType: "weekly_report",
  });

  return warRowOf({
    minutes: null,
    placementId: placement.slug,
    record: weekly,
    revision,
    studentName: placement.student.name,
    weekNumber: placementWeekNumber({
      confirmedAt: placement.confirmedAt,
      officialStartDate: placement.officialStartDate,
      weekStartDate: weekly.weekStartDate,
    }),
  });
};

const submitNewNarrative = async (
  tx: TransactionClient,
  input: WorkflowInput<"submitNarrative">,
  events: RecordedEvents,
  context: {
    file: { id: bigint };
    now: Date;
    placement: { id: bigint };
    recordedMinutes: number;
    requirementId: bigint;
    studentId: bigint;
    targetMinutes: number | null;
  }
) => {
  const {
    file,
    now,
    placement,
    recordedMinutes,
    requirementId,
    studentId,
    targetMinutes,
  } = context;

  const createdRow = await tx.documentSubmission.create({
    data: {
      placementId: placement.id,
      requirementId,
      slug: randomUUID(),
      status: "submitted",
      studentId,
      submittedAt: now,
    },
    select: { id: true, slug: true },
  });

  const createdDecoded = decodeRowResult(idSlugRowSchema, createdRow);

  if (Result.isFailure(createdDecoded)) {
    return Result.fail(createdDecoded.failure);
  }

  const created = createdDecoded.success;

  const appendedResult = await appendVersions(tx, {
    files: [{ fileId: file.id }],
    notes: { revision: 1 },
    submissionId: created.id,
    uploadedById: studentId,
  });

  if (Result.isFailure(appendedResult)) {
    return Result.fail(appendedResult.failure);
  }

  events.audits.push({
    action: "narrative.submit",
    actorId: input.actorId,
    actorRole: "student",
    metadata: { recordedMinutes, targetMinutes },
    outcome: "done",
    targetId: created.slug,
    targetType: "document_submission",
  });

  const updatedResult = await readSubmission(tx, created.slug);

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  return toNarrativeRow(updatedResult.success, 0);
};

const prepareNarrativeNotice = async (
  tx: TransactionClient,
  placement: PlacementRecord,
  events: RecordedEvents,
  fileId: bigint
) => {
  const recipient = await tx.placement.findUniqueOrThrow({
    where: { id: placement.id },
    select: {
      narrativeRecordedAt: true,
      adviser: { select: { id: true, email: true } },
    },
  });

  if (recipient.narrativeRecordedAt !== null || !recipient.adviser) {
    return false;
  }

  events.notices.push({
    recipient: {
      userId: String(recipient.adviser.id),
      email: recipient.adviser.email,
    },
    relatedId: placement.slug,
    relatedType: "placement",
    template: studentNoticeTemplates.narrativeSubmitted,
    dedupeKey: `narrative-submit-${String(fileId)}`,
    variables: {},
  });

  return true;
};

const submitNarrativeTx = async (
  tx: TransactionClient,
  input: WorkflowInput<"submitNarrative">,
  events: RecordedEvents
) => {
  const studentId = requireBigInt(input.actorId, "student_record_missing");

  const placementResult = await activePlacementFor(tx, studentId);

  if (Result.isFailure(placementResult)) {
    return Result.fail(placementResult.failure);
  }

  const placement = placementResult.success;

  if (placement.slug !== input.placementId) {
    throw notFoundError("placement");
  }

  const recordedMinutes = input.officialMinutes;
  const targetMinutes = targetMinutesOf(placement);
  const gate = hoursGate({ recordedMinutes, targetMinutes });

  if (!gate.open) {
    throw gateConflict(targetMinutes);
  }

  const fileResult = await requireOwnedCleanFile(tx, {
    slug: input.documentId,
    uploaderId: studentId,
  });

  if (Result.isFailure(fileResult)) {
    return Result.fail(fileResult.failure);
  }

  const file = fileResult.success;

  if (!(await prepareNarrativeNotice(tx, placement, events, file.id))) {
    return Result.succeed(null);
  }

  const consumed = await tx.narrativeDraft.deleteMany({
    where: { placementId: placement.id, fileId: file.id },
  });

  if (consumed.count !== 1) {
    return Result.succeed(null);
  }

  const termId = placement.enrollment?.termId ?? null;

  const prior = await tx.requirement.findFirst({
    select: { slug: true },
    where: {
      name: "Narrative report",
      slug: { startsWith: "narrative-report-" },
      scopeTermId: termId,
      scopeSectionId: placement.sectionId,
      scopeProgramId: placement.programId,
      stage: "completion",
      status: "active",
      isCurrent: true,
    },
  });

  const requirementSlug =
    prior?.slug ?? narrativeRequirementSlug(placement.slug);

  const requirementResult = await ensureRequirement(tx, {
    createdById: studentId,
    name: "Narrative report",
    placement,
    slug: requirementSlug,
    stage: "completion",
    termId,
  });

  if (Result.isFailure(requirementResult)) {
    return Result.fail(requirementResult.failure);
  }

  const requirement = requirementResult.success;

  const existingResult = await findSubmissionFor(tx, {
    placementId: placement.id,
    requirementSlug,
  });

  if (Result.isFailure(existingResult)) {
    return Result.fail(existingResult.failure);
  }

  const existing = existingResult.success;

  if (
    existing !== null &&
    (existing.status === "submitted" || existing.status === "under_review")
  ) {
    throw conflictError("report_on_file_awaits_review");
  }

  const now = new Date();

  if (existing === null) {
    return await submitNewNarrative(tx, input, events, {
      file,
      now,
      placement,
      recordedMinutes,
      requirementId: requirement.id,
      studentId,
      targetMinutes,
    });
  }

  const revision =
    Math.max(
      0,
      ...existing.documentSubmissionVersions.map((version) => version.versionNo)
    ) + 1;

  await tx.documentSubmission.update({
    data: {
      reviewFeedback: null,
      reviewedAt: null,
      reviewedById: null,
      status: "submitted",
      submittedAt: now,
    },
    where: { id: existing.id },
  });

  const appendedResult = await appendVersions(tx, {
    files: [{ fileId: file.id }],
    notes: { revision },
    submissionId: existing.id,
    uploadedById: studentId,
  });

  if (Result.isFailure(appendedResult)) {
    return Result.fail(appendedResult.failure);
  }

  events.audits.push({
    action: "narrative.submit",
    actorId: input.actorId,
    actorRole: "student",
    metadata: { recordedMinutes, revision, targetMinutes },
    outcome: "done",
    targetId: existing.slug,
    targetType: "document_submission",
  });

  const updatedResult = await readSubmission(tx, existing.slug);

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  return toNarrativeRow(updatedResult.success, 0);
};

const getProgressFor = async (
  client: TransactionClient,
  input: WorkflowInput<"getProgress">
) => {
  const placementRow = await client.placement.findUnique({
    select: placementCoreSelect,
    where: { slug: input.placementId },
  });

  if (placementRow === null) {
    return Result.succeed(null);
  }

  const placementDecoded = decodeRowResult(
    workflowPlacementRecordSchema,
    placementRow
  );

  if (Result.isFailure(placementDecoded)) {
    return Result.fail(placementDecoded.failure);
  }

  const placement = placementDecoded.success;

  const actorId = actorBigInt(input.actor);

  if (actorId === null) {
    return Result.succeed(null);
  }

  if (input.actor.role === "student") {
    if (placement.studentId !== actorId) {
      return Result.succeed(null);
    }
  } else if (input.actor.role === "adviser") {
    if (placement.adviserId !== actorId) {
      return Result.succeed(null);
    }

    const assigned = await hasActiveAdviserAssignment(client, {
      adviserId: actorId,
      programId: placement.programId,
      sectionId: placement.sectionId,
      termId: placement.enrollment?.termId ?? null,
    });

    if (!assigned) {
      return Result.succeed(null);
    }
  } else {
    return Result.succeed(null);
  }

  const rawDrafts = await client.timeRecord.findMany({
    select: {
      breakMinutes: true,
      renderedMinutes: true,
      timeIn: true,
      timeOut: true,
    },
    where: { placementId: placement.id, status: "draft" },
  });

  const draftsDecoded = Result.all(
    rawDrafts.map((row) => decodeRowResult(draftTimeRowSchema, row))
  );

  if (Result.isFailure(draftsDecoded)) {
    return Result.fail(draftsDecoded.failure);
  }

  const hoursResult = await approvedMinutesFor(client, placement);

  if (Result.isFailure(hoursResult)) {
    return Result.fail(hoursResult.failure);
  }

  const progress: PlacementProgress = {
    completionStatus: placement.status === "completed" ? "completed" : null,
    hours: {
      recordedMinutes: hoursResult.success,
      targetMinutes: targetMinutesOf(placement),
    },
    officialMinutes: 0,
    pefThresholdMinutes: null,
    pefUnlocked: false,
    placementId: placement.slug,
    studentName: placement.student.name,
    weeklyMinutes: draftsDecoded.success.reduce(
      (total, row) => total + netOf(row),
      0
    ),
  };

  return Result.succeed(progress);
};

const listNarrativesFor = async (
  client: TransactionClient,
  input: WorkflowInput<"listNarratives">
) => {
  const actorId = actorBigInt(input.actor);
  const placementWhere: Prisma.PlacementWhereInput = {};

  const statuses: SubmissionRecord["status"][] = [
    "submitted",
    "under_review",
    "needs_revision",
    "rejected",
    "approved",
  ];

  if (input.actor.role === "adviser") {
    if (actorId === null) {
      return Result.succeed([]);
    }

    const scoped = await activeAdviserPlacementWhere(client, actorId);

    if (scoped === null) {
      return Result.succeed([]);
    }

    placementWhere.AND = [scoped];
    statuses.splice(0, statuses.length, "submitted", "under_review");
  } else if (input.actor.role === "student") {
    if (actorId === null) {
      return Result.succeed([]);
    }

    placementWhere.studentId = actorId;
  } else {
    return Result.succeed([]);
  }

  const rawRecords = await client.documentSubmission.findMany({
    orderBy: { submittedAt: "asc" },
    select: submissionSelect,
    where: {
      placement: placementWhere,
      requirement: { slug: { startsWith: "narrative-report" } },
      status: { in: statuses },
    },
  });

  const recordsDecoded = Result.all(
    rawRecords.map((row) =>
      decodeRowResult(workflowSubmissionRecordSchema, row)
    )
  );

  if (Result.isFailure(recordsDecoded)) {
    return Result.fail(recordsDecoded.failure);
  }

  const records = recordsDecoded.success;

  const placementById = new Map(
    records.map((record) => [record.placement.id, record.placement] as const)
  );

  const minuteEntries = await Promise.all(
    [...placementById.entries()].map(
      async ([placementId, placement]) =>
        [placementId, await approvedMinutesFor(client, placement)] as const
    )
  );

  const minutesResult = Result.all(
    minuteEntries.map(([placementId, minutes]) =>
      Result.all({ minutes }).pipe(
        Result.map(({ minutes: value }) => [placementId, value] as const)
      )
    )
  );

  if (Result.isFailure(minutesResult)) {
    return Result.fail(minutesResult.failure);
  }

  const minutesByPlacement = new Map(minutesResult.success);

  return Result.all(
    records.map((record) =>
      toNarrativeRow(record, minutesByPlacement.get(record.placement.id) ?? 0)
    )
  );
};

const reopenWarTx = async (
  tx: TransactionClient,
  input: WorkflowInput<"reopenWar">,
  events: RecordedEvents
) => {
  const recordRow = await tx.weeklyReport.findUnique({
    select: {
      id: true,
      placement: {
        select: {
          adviserId: true,
          confirmedAt: true,
          enrollment: { select: { termId: true } },
          id: true,
          officialStartDate: true,
          programId: true,
          sectionId: true,
          slug: true,
          status: true,
          student: { select: { email: true, id: true, name: true } },
        },
      },
      slug: true,
      status: true,
      weekEndDate: true,
      weekStartDate: true,
    },
    where: { slug: input.submissionId },
  });

  if (recordRow === null) {
    throw notFoundError("signed_report");
  }

  const actorId = await assertAssignedAdviser(
    tx,
    input.actor,
    recordRow.placement,
    "signed_report"
  );

  if (recordRow.status !== "approved" && recordRow.status !== "submitted") {
    throw conflictError("report_not_under_review");
  }

  if (
    recordRow.placement.status === "completed" ||
    recordRow.placement.status === "cancelled" ||
    recordRow.placement.status === "terminated"
  ) {
    throw conflictError("war_placement_completed_or_ended");
  }

  const reason = input.reason.trim();

  if (reason.length < 5) {
    throw validationError("reason_too_short");
  }

  const now = new Date();

  const weekNumber = placementWeekNumber({
    confirmedAt: recordRow.placement.confirmedAt,
    officialStartDate: recordRow.placement.officialStartDate,
    weekStartDate: recordRow.weekStartDate,
  });

  await tx.weeklyReport.update({
    data: {
      reviewFeedback: reason,
      reviewedAt: now,
      reviewedById: actorId,
      status: "needs_revision",
    },
    where: { id: recordRow.id },
  });

  const resettableStatuses =
    recordRow.status === "approved"
      ? (["approved", "submitted", "draft", "needs_revision"] as const)
      : (["submitted", "draft", "needs_revision"] as const);

  await tx.timeRecord.updateMany({
    data: {
      reviewReason: reason,
      reviewedAt: now,
      reviewedById: actorId,
      status: "needs_revision",
    },
    where: {
      placementId: recordRow.placement.id,
      status: { in: [...resettableStatuses] },
      workDate: {
        gte: recordRow.weekStartDate,
        lte: recordRow.weekEndDate,
      },
    },
  });

  events.audits.push({
    action: "weekly_report.reopen",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: {
      previousStatus: recordRow.status,
      weekNumber,
      weekStart: recordRow.weekStartDate.toISOString(),
    },
    outcome: "done",
    reason,
    targetId: recordRow.slug,
    targetType: "weekly_report",
  });
  recordStudentNotice(events, {
    relatedId: recordRow.slug,
    relatedType: "weekly_report",
    student: recordRow.placement.student,
    template: studentNoticeTemplates.warReturned,
    variables: {
      reason,
      status: "returned",
      week: String(weekNumber),
    },
  });

  const updated = await tx.weeklyReport.findUniqueOrThrow({
    select: weeklySelect,
    where: { id: recordRow.id },
  });

  const decoded = decodeWeeklyRow(updated);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed({
    auditEvents: events.audits,
    noticeEvents: events.notices,
    report: warRowOf({
      minutes: null,
      placementId: decoded.success.placement.slug,
      record: decoded.success,
      studentName: decoded.success.placement.student.name,
      weekNumber: placementWeekNumber({
        confirmedAt: decoded.success.placement.confirmedAt,
        officialStartDate: decoded.success.placement.officialStartDate,
        weekStartDate: decoded.success.weekStartDate,
      }),
    }).pipe(Result.getOrThrow),
  });
};

const listWarQueueFor = async (
  client: TransactionClient,
  input: WorkflowInput<"listWarQueue">
) => {
  const actorId = actorBigInt(input.actor);
  const placementWhere: Prisma.PlacementWhereInput = {};

  if (input.actor.role === "adviser") {
    if (actorId === null) {
      return Result.succeed([]);
    }

    const scoped = await activeAdviserPlacementWhere(client, actorId);

    if (scoped === null) {
      return Result.succeed([]);
    }

    placementWhere.AND = [scoped];
  } else if (input.actor.role === "student") {
    if (actorId === null) {
      return Result.succeed([]);
    }

    placementWhere.studentId = actorId;
  } else {
    return Result.succeed([]);
  }

  const rawRecords = await client.weeklyReport.findMany({
    orderBy: { submittedAt: "asc" },
    select: weeklySelect,
    where: { placement: placementWhere, status: "submitted" },
  });

  const recordsDecoded = Result.all(
    rawRecords.map((row) => decodeWeeklyRow(row))
  );

  if (Result.isFailure(recordsDecoded)) {
    return Result.fail(recordsDecoded.failure);
  }

  return Result.all(
    recordsDecoded.success.map((record) =>
      Result.map(
        warRowOf({
          minutes: null,
          placementId: record.placement.slug,
          record,
          studentName: record.placement.student.name,
          weekNumber: weekNumberFor(
            record.placement.officialStartDate ?? record.placement.confirmedAt,
            record.weekStartDate
          ),
        }),
        (warRow) => warRow
      )
    )
  );
};

const listWarReportsFor = async (
  client: TransactionClient,
  input: WorkflowInput<"listWarReports">
) => {
  const studentId = requireBigInt(input.actorId, "student_record_missing");

  const placementResult = await activePlacementFor(client, studentId);

  if (Result.isFailure(placementResult)) {
    return Result.fail(placementResult.failure);
  }

  const placement = placementResult.success;

  const rawRecords = await client.weeklyReport.findMany({
    orderBy: { weekStartDate: "asc" },
    select: {
      slug: true,
      status: true,
      updatedAt: true,
      weekEndDate: true,
      weekStartDate: true,
    },
    where: { placementId: placement.id },
  });

  const recordsDecoded = Result.all(
    rawRecords.map((row) => decodeRowResult(warReportListRowSchema, row))
  );

  if (Result.isFailure(recordsDecoded)) {
    return Result.fail(recordsDecoded.failure);
  }

  const rawTimeRows = await client.timeRecord.findMany({
    orderBy: { workDate: "asc" },
    select: {
      breakMinutes: true,
      renderedMinutes: true,
      slug: true,
      timeIn: true,
      timeOut: true,
      workDate: true,
    },
    where: {
      placementId: placement.id,
      status: { not: "voided" },
    },
  });

  const timeRowsDecoded = Result.all(
    rawTimeRows.map((row) => decodeRowResult(warReportTimeRowSchema, row))
  );

  if (Result.isFailure(timeRowsDecoded)) {
    return Result.fail(timeRowsDecoded.failure);
  }

  const rawJournals = await client.dailyJournal.findMany({
    select: { accomplishments: true, journalDate: true },
    where: { deletedAt: null, placementId: placement.id },
  });

  const journalsDecoded = Result.all(
    rawJournals.map((row) => decodeRowResult(warReportJournalRowSchema, row))
  );

  if (Result.isFailure(journalsDecoded)) {
    return Result.fail(journalsDecoded.failure);
  }

  const journalByDate = new Map(
    journalsDecoded.success.map((row) => [
      dateOnly(row.journalDate).toISOString(),
      row.accomplishments,
    ])
  );

  return Result.all(
    recordsDecoded.success.map((record) => {
      const days = timeRowsDecoded.success
        .filter(
          (row) =>
            row.workDate.getTime() >= record.weekStartDate.getTime() &&
            row.workDate.getTime() <= record.weekEndDate.getTime()
        )
        .map((row) => ({
          accomplishments:
            journalByDate.get(dateOnly(row.workDate).toISOString()) ?? "",
          id: row.slug,
          netMinutes: netOf(row),
          ranges: [
            {
              endMinute: minutesOfDay(row.timeOut),
              startMinute: minutesOfDay(row.timeIn),
            },
          ],
          workDate: row.workDate.toISOString(),
        }));

      return Result.succeed({
        days,
        draftUpdatedAt:
          record.status === "draft" || record.status === "needs_revision"
            ? record.updatedAt.toISOString()
            : null,
        weekEnd: record.weekEndDate.toISOString(),
        weekNumber: weekNumberFor(
          placement.officialStartDate ?? placement.confirmedAt,
          record.weekStartDate
        ),
        weekStart: record.weekStartDate.toISOString(),
        weeklyMinutes: weekMinutes(days),
      });
    })
  );
};

type WorkflowInput<K extends keyof RecordsWorkflowRepositoryContract> =
  Parameters<RecordsWorkflowRepositoryContract[K]>[0];

const deleteWarDraftImpl = async (
  db: Database,
  input: Parameters<RecordsWorkflowRepositoryContract["deleteWarDraft"]>[0],
  events: RecordedEvents
) => {
  const tx = db;
  const studentId = requireBigInt(input.actorId, "student_record_missing");

  const placementResult = await activePlacementFor(tx, studentId);

  if (Result.isFailure(placementResult)) {
    return Result.fail(placementResult.failure);
  }

  const placement = placementResult.success;
  const weekStart = weekStartOf(input.weekStart);

  const recordRow = await tx.weeklyReport.findUnique({
    select: { id: true, slug: true, status: true },
    where: {
      placementId_weekStartDate: {
        placementId: placement.id,
        weekStartDate: weekStart,
      },
    },
  });

  if (recordRow === null) {
    throw notFoundError("draft");
  }

  const recordDecoded = decodeRowResult(weeklyOwnedRowSchema, recordRow);

  if (Result.isFailure(recordDecoded)) {
    return Result.fail(recordDecoded.failure);
  }

  const record = recordDecoded.success;

  if (record.status === "submitted" || record.status === "approved") {
    throw conflictError("war_draft_signed_copy_on_file");
  }

  await tx.timeRecord.deleteMany({
    where: {
      placementId: placement.id,
      status: { in: ["draft", "needs_revision"] },
      workDate: { gte: weekStart, lte: endOfWeek(weekStart) },
    },
  });
  await tx.weeklyReport.delete({ where: { id: record.id } });
  events.audits.push({
    action: "weekly_report.draft.delete",
    actorId: input.actorId,
    actorRole: "student",
    outcome: "done",
    targetId: record.slug,
    targetType: "weekly_report",
  });

  return Result.succeed({ placementId: placement.slug });
};

const saveJournalEntryImpl = async (
  db: Database,
  input: Parameters<RecordsWorkflowRepositoryContract["saveJournalEntry"]>[0]
) => {
  const tx = db;
  const studentId = requireBigInt(input.actorId, "student_record_missing");

  const placementResult = await activePlacementFor(tx, studentId);

  if (Result.isFailure(placementResult)) {
    return Result.fail(placementResult.failure);
  }

  const placement = placementResult.success;
  const journalDate = dateOnly(new Date(input.entryDate));

  const entryId =
    input.entryId === null || input.entryId.trim().length === 0
      ? null
      : input.entryId;

  if (entryId !== null) {
    const ownedRow = await tx.dailyJournal.findFirst({
      select: { id: true },
      where: { deletedAt: null, slug: entryId, studentId },
    });

    if (ownedRow === null) {
      throw notFoundError("note");
    }

    const ownedDecoded = decodeRowResult(idRowSchema, ownedRow);

    if (Result.isFailure(ownedDecoded)) {
      return Result.fail(ownedDecoded.failure);
    }

    const updatedRow = await tx.dailyJournal.update({
      data: {
        accomplishments: input.body,
        journalDate,
        status: "saved",
      },
      select: {
        accomplishments: true,
        journalDate: true,
        slug: true,
        updatedAt: true,
      },
      where: { id: ownedDecoded.success.id },
    });

    return Result.map(
      decodeRowResult(warJournalRowSchema, updatedRow),
      (updated) => ({
        body: updated.accomplishments,
        entryDate: updated.journalDate.toISOString(),
        id: updated.slug,
        updatedAt: updated.updatedAt.toISOString(),
      })
    );
  }

  const savedRow = await tx.dailyJournal.upsert({
    create: {
      accomplishments: input.body,
      journalDate,
      placementId: placement.id,
      slug: randomUUID(),
      status: "saved",
      studentId,
    },
    select: {
      accomplishments: true,
      journalDate: true,
      slug: true,
      updatedAt: true,
    },
    update: { accomplishments: input.body, status: "saved" },
    where: {
      placementId_journalDate: {
        journalDate,
        placementId: placement.id,
      },
    },
  });

  return Result.map(
    decodeRowResult(warJournalRowSchema, savedRow),
    (saved) => ({
      body: saved.accomplishments,
      entryDate: saved.journalDate.toISOString(),
      id: saved.slug,
      updatedAt: saved.updatedAt.toISOString(),
    })
  );
};

const reviewPage = async (
  db: Database,
  input: Parameters<RecordsWorkflowRepositoryContract["readNarrativeReview"]>[0]
) => {
  const historyPage = Math.max(1, Math.min(input.historyPage ?? 1, 100_000));

  const skip = (historyPage - 1) * 25;

  if (input.lock) {
    await db.$queryRaw`SELECT id FROM placements WHERE slug = ${input.placementId} FOR UPDATE`;
  }

  const placement = await db.placement.findUnique({
    where: { slug: input.placementId },
    select: {
      ...placementCoreSelect,
      narrativePrecheck: true,
      narrativePrecheckedAt: true,
      narrativeRecordedAt: true,
      narrativeApprovedAt: true,
      _count: {
        select: {
          narrativeReviews: {
            where: { action: { in: ["record", "approve", "revise"] } },
          },
        },
      },
      narrativeReviews: { skip, take: 26, orderBy: { id: "desc" } },
      documentSubmissions: {
        where: {
          requirement: { slug: { startsWith: "narrative-report-" } },
        },
        orderBy: { id: "desc" },
        take: 1,
        select: {
          id: true,
          slug: true,
          status: true,
          documentSubmissionVersions: {
            orderBy: { versionNo: "desc" },
            take: 26,
            skip,
            where:
              input.documentId === undefined
                ? {}
                : { file: { slug: input.documentId } },
            select: {
              versionNo: true,
              createdAt: true,
              file: { select: { slug: true, originalFilename: true } },
            },
          },
        },
      },
    },
  });

  return { placement, historyPage, skip };
};

const latestRevision = async (
  db: Database,
  skip: number,
  submissionId: bigint | undefined,
  first: { versionNo: number } | undefined
) => {
  if (skip === 0 || submissionId === undefined) {
    return first;
  }

  return await db.documentSubmissionVersion.findFirst({
    where: { submissionId },
    orderBy: { versionNo: "desc" },
    select: { versionNo: true },
  });
};

const reviewTimestamp = (value: Date | null) => value?.toISOString() ?? null;

const receiptData = (action: string, recordedAt: Date | null, now: Date) => ({
  narrativeRecordedAt: action === "revise" ? null : (recordedAt ?? now),
  narrativeApprovedAt: action === "approve" ? now : null,
});

const approveDigitalCopy = async (
  db: Database,
  placementId: bigint,
  adviserId: bigint,
  now: Date
) => {
  const pending = await db.documentSubmission.findFirst({
    where: {
      placementId,
      requirement: { slug: { startsWith: "narrative-report-" } },
      status: { in: ["submitted", "under_review"] },
    },
    orderBy: { id: "desc" },
    select: {
      id: true,
      documentSubmissionVersions: {
        orderBy: { versionNo: "desc" },
        take: 1,
        select: { id: true },
      },
    },
  });

  if (!pending) {
    return;
  }

  await db.documentSubmission.update({
    where: { id: pending.id },
    data: {
      status: "approved",
      approvedVersionId: pending.documentSubmissionVersions[0]?.id ?? null,
      reviewedAt: now,
      reviewedById: adviserId,
    },
  });
};

const physicalNotice = {
  approve: studentNoticeTemplates.narrativeAccepted,
  record: studentNoticeTemplates.narrativeRecorded,
  revise: studentNoticeTemplates.narrativeReturned,
} as const;

const buildPrismaRecordsWorkflowRepository = (db: Database) =>
  ({
    decideNarrative: (input) =>
      dbResultCall("save_report_decision", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await runOnClient(
            db,
            async (tx) => await decideNarrativeTx(tx, input, events)
          ),
          (narrative) => ({
            auditEvents: events.audits,
            narrative,
            noticeEvents: events.notices,
          })
        );
      }),
    decideWar: (input) =>
      dbResultCall("save_report_decision", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await runOnClient(
            db,
            async (tx) => await decideWarTx(tx, input, events)
          ),
          (report) => ({
            auditEvents: events.audits,
            noticeEvents: events.notices,
            report,
          })
        );
      }),
    warPlacementSlug: (slug) =>
      dbResultCall("save_report_decision", async () => {
        const row = await db.weeklyReport.findUnique({
          where: { slug },
          select: { placement: { select: { slug: true } } },
        });

        return Result.succeed(row?.placement.slug ?? null);
      }),
    reopenWar: (input) =>
      dbResultCall("save_report_decision", async () => {
        const events = createRecordedEvents();

        return await reopenWarTx(db, input, events);
      }),
    deleteJournalEntry: (input) =>
      dbResultCall("delete_note", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await runOnClient(db, async (tx) => {
            const studentId = requireBigInt(
              input.actorId,
              "student_record_missing"
            );

            const entryRow = await tx.dailyJournal.findFirst({
              select: { id: true, slug: true },
              where: { deletedAt: null, slug: input.entryId, studentId },
            });

            if (entryRow === null) {
              throw notFoundError("note");
            }

            const entryDecoded = decodeRowResult(idSlugRowSchema, entryRow);

            if (Result.isFailure(entryDecoded)) {
              return Result.fail(entryDecoded.failure);
            }

            const entry = entryDecoded.success;

            await tx.dailyJournal.update({
              data: { deletedAt: new Date(), deletedById: studentId },
              where: { id: entry.id },
            });
            events.audits.push({
              action: "journal.delete",
              actorId: input.actorId,
              actorRole: "student",
              outcome: "done",
              targetId: entry.slug,
              targetType: "daily_journal",
            });

            return Result.succeed({ id: entry.slug });
          }),
          (outcome) => ({ ...outcome, auditEvents: events.audits })
        );
      }),
    listJournal: (input) =>
      dbResultCall("read_notes", async () => {
        const studentId = requireBigInt(
          input.actorId,
          "student_record_missing"
        );

        const rawEntries = await db.dailyJournal.findMany({
          orderBy: [{ journalDate: "desc" }, { createdAt: "desc" }],
          select: {
            accomplishments: true,
            journalDate: true,
            slug: true,
            updatedAt: true,
          },
          where: { deletedAt: null, studentId },
        });

        return Result.all(
          rawEntries.map((row) =>
            Result.map(decodeRowResult(warJournalRowSchema, row), (entry) => ({
              body: entry.accomplishments,
              entryDate: entry.journalDate.toISOString(),
              id: entry.slug,
              updatedAt: entry.updatedAt.toISOString(),
            }))
          )
        );
      }),
    saveJournalEntry: (input) =>
      dbResultCall(
        "save_note",
        async () => await saveJournalEntryImpl(db, input)
      ),
    deleteWarDraft: (input) =>
      dbResultCall("delete_draft", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await deleteWarDraftImpl(db, input, events),
          (outcome) => ({ ...outcome, auditEvents: events.audits })
        );
      }),
    saveWarDraft: (input) =>
      dbResultCall("save_draft", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await runOnClient(
            db,
            async (tx) => await saveWarDraftTx(tx, input, events)
          ),
          (report) => ({ auditEvents: events.audits, report })
        );
      }),
    submitSignedWar: (input) =>
      Effect.gen(function* submitSignedWarEffect() {
        const studentId = requireBigInt(
          input.actorId,
          "student_record_missing"
        );

        const file = yield* dbResultCall("submit_signed_report", async () => {
          const row = await db.file.findUnique({
            select: {
              mimeType: true,
              originalFilename: true,
              scanStatus: true,
              storageKey: true,
              uploadedById: true,
            },
            where: { slug: input.documentId },
          });

          if (row === null) {
            throw validationError("file_choose_again");
          }

          return Result.succeed(row);
        });

        if (file.uploadedById !== studentId) {
          return yield* validationError("file_not_owned");
        }

        if (file.scanStatus !== "clean") {
          return yield* conflictError("file_not_ready_review");
        }

        const verifiedHash = yield* verifiedSha256Of(file);

        if (verifiedHash !== input.contentSha256) {
          return yield* validationError("hash_mismatch");
        }

        const events = createRecordedEvents();

        return yield* dbResultCall("submit_signed_report", async () =>
          Result.map(
            await runOnClient(
              db,
              async (tx) =>
                await submitSignedWarTx(
                  tx,
                  { ...input, contentSha256: verifiedHash },
                  events
                )
            ),
            (report) => ({ auditEvents: events.audits, report })
          )
        );
      }),
    readNarrativeReview: (input) =>
      dbResultCall("read_reports", async () => {
        const { placement, historyPage, skip } = await reviewPage(db, input);

        if (!placement) {
          return Result.succeed(null);
        }

        if (input.actor.role === "adviser") {
          await assertAssignedAdviser(db, input.actor, placement, "report");
        } else if (
          input.actor.role !== "student" ||
          actorBigInt(input.actor) !== placement.studentId
        ) {
          return Result.succeed(null);
        }

        const [submission] = placement.documentSubmissions;
        const versions = submission?.documentSubmissionVersions ?? [];

        const latest = await latestRevision(
          db,
          skip,
          submission?.id,
          versions[0]
        );

        return Result.succeed({
          student: placement.student.name,
          active: placement.status === "active",
          mode: placement.narrativePrecheck,
          recordedAt: reviewTimestamp(placement.narrativeRecordedAt),
          approvedAt: reviewTimestamp(placement.narrativeApprovedAt),
          precheckedAt: reviewTimestamp(placement.narrativePrecheckedAt),
          pending:
            submission?.status === "submitted" ||
            submission?.status === "under_review",
          physicalRevision: placement._count.narrativeReviews,
          needsRedelivery:
            placement._count.narrativeReviews > 0 &&
            placement.narrativeRecordedAt === null,
          returned: submission?.status === "needs_revision",
          submissionId: submission?.slug ?? null,
          historyPage,
          hasOlder:
            versions.length > 25 || placement.narrativeReviews.length > 25,
          revision: latest?.versionNo ?? 0,
          files: versions.slice(0, 25).map((row) => ({
            documentId: row.file.slug,
            fileName: row.file.originalFilename,
            revision: row.versionNo,
            submittedAt: row.createdAt.toISOString(),
          })),
          history: placement.narrativeReviews.slice(0, 25).map((row) => ({
            action: row.action,
            feedback: row.feedback,
            reviewedAt: row.reviewedAt.toISOString(),
            revision: row.revision,
          })),
        });
      }),
    updateNarrativeReview: (input) =>
      dbResultCall("save_report_decision", async () => {
        const { action, now } = input;

        const adviserId = requireBigInt(
          input.actor.userId,
          "placement_record_missing"
        );

        const mode =
          action === "disabled" ||
          action === "optional" ||
          action === "required";

        const placement = await db.placement.findUniqueOrThrow({
          where: { slug: input.placementId },
          select: {
            id: true,
            narrativeRecordedAt: true,
            student: { select: { id: true, email: true } },
          },
        });

        const review = await db.narrativeReview.create({
          data: {
            placementId: placement.id,
            adviserId,
            action,
            revision: input.revision || null,
            feedback: input.feedback || null,
            reviewedAt: now,
          },
        });

        await db.placement.update({
          where: {
            id: placement.id,
            adviserId,
            status: "active",
            narrativeApprovedAt: null,
          },
          data: mode
            ? { narrativePrecheck: action }
            : receiptData(action, placement.narrativeRecordedAt, now),
        });

        if (action === "approve") {
          await approveDigitalCopy(db, placement.id, adviserId, now);
        }

        const events = createRecordedEvents();

        if (!mode) {
          events.notices.push({
            dedupeKey: `narrative-review-${String(review.id)}`,
            relatedId: input.placementId,
            relatedType: "placement",
            recipient: {
              userId: String(placement.student.id),
              email: placement.student.email,
            },
            template: physicalNotice[action],
            variables: { reason: input.feedback, status: action },
          });
        }

        return Result.succeed({ noticeEvents: events.notices });
      }),
    readNarrativeFiles: (input) =>
      dbResultCall("read_reports", async () => {
        const placement = await db.placement.findFirst({
          where: {
            slug: input.placementId,
            studentId: requireBigInt(input.actorId, "student_record_missing"),
          },
          select: {
            status: true,
            narrativeDraft: {
              select: {
                file: { select: { slug: true, originalFilename: true } },
              },
            },
            documentSubmissions: {
              take: 1,
              orderBy: { id: "desc" },
              where: {
                requirement: { slug: { startsWith: "narrative-report-" } },
              },
              select: { status: true },
            },
          },
        });

        if (!placement) {
          return Result.succeed(null);
        }

        const draft = placement.narrativeDraft?.file;

        return Result.succeed({
          draft: draft
            ? { documentId: draft.slug, fileName: draft.originalFilename }
            : null,
          editable:
            placement.status === "active" &&
            placement.documentSubmissions.every(
              (row) =>
                row.status === "approved" ||
                row.status === "needs_revision" ||
                row.status === "rejected"
            ),
        });
      }),
    saveNarrativeDraft: (input) =>
      dbResultCall("submit_report", async () => {
        const studentId = requireBigInt(
          input.actorId,
          "student_record_missing"
        );

        const placement = await db.placement.findFirst({
          where: {
            slug: input.placementId,
            studentId,
            status: "active",
            narrativeRecordedAt: null,
            documentSubmissions: {
              none: {
                requirement: { slug: { startsWith: "narrative-report-" } },
                status: { notIn: ["approved", "needs_revision", "rejected"] },
              },
            },
          },
          select: { id: true },
        });

        if (!placement) {
          return Result.succeed(null);
        }

        const file = await db.file.findUniqueOrThrow({
          where: { slug: input.fileSlug, uploadedById: studentId },
          select: { id: true, slug: true },
        });

        await db.narrativeDraft.upsert({
          where: { placementId: placement.id },
          create: { placementId: placement.id, fileId: file.id },
          update: { fileId: file.id },
        });

        return Result.succeed(file.slug);
      }),
    submitNarrative: (input) =>
      dbResultCall("submit_report", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await runOnClient(
            db,
            async (tx) => await submitNarrativeTx(tx, input, events)
          ),
          (narrative) => ({
            auditEvents: events.audits,
            narrative,
            noticeEvents: events.notices,
          })
        );
      }).pipe(
        Effect.flatMap(({ narrative, auditEvents, noticeEvents }) =>
          narrative === null
            ? Effect.fail(validationError("file_choose_again"))
            : Effect.succeed({ narrative, auditEvents, noticeEvents })
        )
      ),
    getProgress: (input) =>
      Effect.gen(function* getProgressEffect() {
        const progress = yield* dbResultCall(
          "read_placement",
          async () => await getProgressFor(db, input)
        );

        if (progress === null) {
          return null;
        }

        const workRepository = yield* WorkRecordsRepository;

        const workPlacement = yield* workRepository.readPlacementBySlug(
          progress.placementId
        );

        if (workPlacement === null) {
          return progress;
        }

        const facts = yield* workRepository.readCreditFacts(workPlacement);
        const credit = computePlacementCredit(facts);

        return {
          ...progress,
          hours: {
            recordedMinutes: credit.officialMinutes,
            targetMinutes: progress.hours.targetMinutes,
          },
          officialMinutes: credit.officialMinutes,
          pefThresholdMinutes: facts.pefThresholdMinutes,
          pefUnlocked: credit.pefUnlocked,
        } satisfies PlacementProgress;
      }),
    listNarratives: (input) =>
      dbResultCall(
        "read_reports",
        async () => await listNarrativesFor(db, input)
      ),
    listWarQueue: (input) =>
      dbResultCall(
        "read_signed_reports",
        async () => await listWarQueueFor(db, input)
      ),
    listWarReports: (input) =>
      dbResultCall(
        "read_weekly_reports",
        async () => await listWarReportsFor(db, input)
      ),
  }) satisfies RecordsWorkflowRepositoryContract;

export const createPrismaRecordsWorkflowRepository = () =>
  repositoryOnActiveDatabase(buildPrismaRecordsWorkflowRepository);
