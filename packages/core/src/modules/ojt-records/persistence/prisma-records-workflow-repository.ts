import { createHash, randomUUID } from "node:crypto";

import type {
  Database,
  ResultType,
  Collection,
  CollectionRowOf,
  DefaultCollectionTypeState,
  HasRow,
  HasTypeState,
  Condition,
  ModelAccessor,
  PostgresClient,
} from "@catalyst-v2/db";
import { and, or } from "@catalyst-v2/db";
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
  NarrativeStatus,
  WarDayInput,
  WarDecision,
  WarSubmissionStatus,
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

interface PlacementDeploymentUpdate {
  deployedAt?: Date;
  officialStartDate?: string;
  status?: "active";
}

type DbContract<T> = T extends PostgresClient<infer C> ? C : never;

type Contract = DbContract<Database>;

type PlacementPredicate = (
  x: ModelAccessor<Contract, "Placement", "public">
) => Condition<Contract>;

type IncludeRefinement<Model extends string> = Pick<
  Collection<Contract, Model>,
  "select" | "include" | "orderBy" | "limit" | "where"
> &
  HasRow<CollectionRowOf<Collection<Contract, Model>>> &
  HasTypeState<DefaultCollectionTypeState> & { readonly modelName: Model };

const requireRow = <T>(
  value: T | null,
  reason: "placement" | "signed_report" | "submission" | "note"
) => {
  if (value === null) {
    throw notFoundError(reason);
  }

  return value;
};

const asDate = (value: Date | string) =>
  value instanceof Date ? value : dateOnlyToUtc(value);

const asOptionalDate = (value: Date | string | null) =>
  value === null ? null : asDate(value);

const asDateOnly = (value: Date | string) =>
  value instanceof Date ? utcToDateOnly(value) : value;

const normalizePlacementDates = <
  T extends {
    officialCompletionDate?: Date | string | null;
    officialStartDate: Date | string | null;
  },
>(
  placement: T | null
) => {
  if (placement === null) {
    return null;
  }

  const normalized: Omit<T, "officialCompletionDate" | "officialStartDate"> & {
    officialCompletionDate?: Date | null | undefined;
    officialStartDate: Date | null;
  } = {
    ...placement,
    officialCompletionDate: undefined,
    officialStartDate: asOptionalDate(placement.officialStartDate),
  };

  if (placement.officialCompletionDate !== undefined) {
    normalized.officialCompletionDate = asOptionalDate(
      placement.officialCompletionDate
    );
  }

  return normalized;
};

const decodeWeeklyRow = (row: WeeklyQueryRecord) =>
  Schema.decodeUnknownResult(workflowWeeklyRecordSchema)({
    ...row,
    placement: requireRow(
      normalizePlacementDates(row.placement),
      "signed_report"
    ),
    weekEndDate: asDate(row.weekEndDate),
    weekStartDate: asDate(row.weekStartDate),
  });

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

  const { termId } = input;

  const row = await tx.orm.public.AdviserAssignment.select("id")
    .where((x) =>
      and(
        x.adviser.some((a) =>
          and(
            a.archivedAt.isNull(),
            a.role.eq("adviser"),
            a.status.eq("active")
          )
        ),
        x.adviserId.eq(input.adviserId),
        x.programId.eq(input.programId),
        x.revokedAt.isNull(),
        x.status.eq("active"),
        x.term.some((t) => t.archivedAt.isNull()),
        x.termId.eq(termId),
        input.sectionId === null
          ? x.sectionId.isNull()
          : or(x.sectionId.eq(input.sectionId), x.sectionId.isNull())
      )
    )
    .first();

  return row !== null;
};

const activeAdviserPlacementWhere = async (
  tx: TransactionClient,
  adviserId: bigint
) => {
  const assignments = await tx.orm.public.AdviserAssignment.select(
    "programId",
    "sectionId",
    "termId"
  )
    .where((x) =>
      and(
        x.adviser.some((a) =>
          and(
            a.archivedAt.isNull(),
            a.role.eq("adviser"),
            a.status.eq("active")
          )
        ),
        x.adviserId.eq(adviserId),
        x.programId.isNotNull(),
        x.revokedAt.isNull(),
        x.status.eq("active"),
        x.term.some((t) => t.archivedAt.isNull())
      )
    )
    .all();

  const scopes = assignments.flatMap((assignment) => {
    if (assignment.programId === null) {
      return [];
    }

    const { programId } = assignment;
    const { sectionId } = assignment;
    const { termId } = assignment;

    const scope: PlacementPredicate = (p) =>
      and(
        or(
          p.enrollment.some((e) => e.termId.eq(termId)),
          p.section.some((s) => s.termId.eq(termId))
        ),
        p.programId.eq(programId),
        ...(sectionId === null ? [] : [p.sectionId.eq(sectionId)])
      );

    return [scope];
  });

  if (scopes.length === 0) {
    return null;
  }

  return (p: ModelAccessor<Contract, "Placement", "public">) =>
    and(p.adviserId.eq(adviserId), or(...scopes.map((scope) => scope(p))));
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

const fileFields = [
  "checksumSha256",
  "id",
  "originalFilename",
  "scanStatus",
  "sizeBytes",
  "slug",
  "uploadedById",
] as const;

type FileRecord = Schema.Schema.Type<typeof workflowFileRowSchema>;

const resolveFile = async (client: TransactionClient, slug: string) => {
  const file = await client.orm.public.File.select(...fileFields)
    .where({ slug })
    .first();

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

const refinePlacement = (p: IncludeRefinement<"Placement">) =>
  p
    .select(
      "adviserId",
      "applicationId",
      "carryOverMinutes",
      "companyId",
      "confirmedAt",
      "enrollmentId",
      "externalRequestId",
      "id",
      "officialCompletionDate",
      "officialStartDate",
      "programId",
      "requiredHoursSnapshot",
      "sectionId",
      "slug",
      "source",
      "status",
      "studentId",
      "supervisorName"
    )
    .include("adviser", (a) => a.select("id", "name"))
    .include("application", (a) => a.select("slug"))
    .include("company", (c) => c.select("registeredName", "slug"))
    .include("enrollment", (e) =>
      e.select("id", "programId", "sectionId", "termId")
    )
    .include("program", (program) =>
      program.select(
        "abbreviation",
        "id",
        "institutionId",
        "requiredHoursDefault"
      )
    )
    .include("section", (s) => s.select("generatedName", "id"))
    .include("student", (s) => s.select("email", "id", "name"));

const placementQuery = (client: TransactionClient) =>
  client.orm.public.Placement.select(
    "adviserId",
    "applicationId",
    "carryOverMinutes",
    "companyId",
    "confirmedAt",
    "enrollmentId",
    "externalRequestId",
    "id",
    "officialCompletionDate",
    "officialStartDate",
    "programId",
    "requiredHoursSnapshot",
    "sectionId",
    "slug",
    "source",
    "status",
    "studentId",
    "supervisorName"
  )
    .include("adviser", (a) => a.select("id", "name"))
    .include("application", (a) => a.select("slug"))
    .include("company", (c) => c.select("registeredName", "slug"))
    .include("enrollment", (e) =>
      e.select("id", "programId", "sectionId", "termId")
    )
    .include("program", (p) =>
      p.select("abbreviation", "id", "institutionId", "requiredHoursDefault")
    )
    .include("section", (s) => s.select("generatedName", "id"))
    .include("student", (s) => s.select("email", "id", "name"));

type PlacementRecord = Schema.Schema.Type<typeof workflowPlacementRecordSchema>;

const approvedMinutesFor = async (
  client: TransactionClient,
  placement: PlacementRecord
) => {
  const rawRows = await client.orm.public.TimeRecord.select(
    "renderedMinutes",
    "status"
  )
    .where({ placementId: placement.id, status: "approved" })
    .all();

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
  const placement = await placementQuery(client)
    .where({ status: "active", studentId })
    .orderBy((p) => p.confirmedAt.desc())
    .first();

  if (placement === null) {
    throw conflictError("student_no_active_placement");
  }

  const decoded = decodeRowResult(
    workflowPlacementRecordSchema,
    requireRow(normalizePlacementDates(placement), "placement")
  );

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
  const existing = await client.orm.public.Requirement.select("id")
    .where({ slug: input.slug })
    .first();

  if (existing !== null) {
    return decodeRowResult(idRowSchema, existing);
  }

  const created = await client.orm.public.Requirement.select("id").create({
    createdById: input.createdById,
    name: input.name,
    scopeProgramId: input.placement.programId,
    scopeSectionId: input.placement.sectionId,
    scopeTermId: input.termId,
    slug: input.slug,
    stage: input.stage,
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
  const latest = await client.orm.public.DocumentSubmissionVersion.select(
    "versionNo"
  )
    .where({ submissionId: input.submissionId })
    .orderBy((v) => v.versionNo.desc())
    .first();

  await client.orm.public.DocumentSubmissionVersion.where({
    submissionId: input.submissionId,
  }).updateAndCount({ isCurrent: false });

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
        await client.orm.public.DocumentSubmissionVersion.create({
          fileId: file.fileId,
          slug: randomUUID(),
          submissionId: input.submissionId,
          submissionNotes: notesFor({ ...input.notes, kind: file.kind }),
          uploadedById: input.uploadedById,
          versionNo: baseVersion + index + 1,
        })
    )
  );

  return Result.succeed(null);
};

const submissionQuery = (client: TransactionClient) =>
  client.orm.public.DocumentSubmission.select(
    "createdAt",
    "id",
    "reviewFeedback",
    "reviewedAt",
    "reviewedById",
    "slug",
    "status",
    "studentId",
    "submittedAt",
    "updatedAt"
  )
    .include("placement", (p) => refinePlacement(p))
    .include("requirement", (r) => r.select("slug"))
    .include("documentSubmissionVersions", (v) =>
      v
        .select("createdAt", "fileId", "id", "submissionNotes", "versionNo")
        .orderBy((x) => x.versionNo.asc())
        .include("file", (f) =>
          f.select("originalFilename", "sizeBytes", "slug")
        )
    );

type SubmissionRecord = Schema.Schema.Type<
  typeof workflowSubmissionRecordSchema
>;

type VersionRecord = SubmissionRecord["documentSubmissionVersions"][number];

const normalizeSubmissionRow = (
  row: ResultType<ReturnType<typeof submissionQuery>>
) => ({
  ...row,
  placement: requireRow(normalizePlacementDates(row.placement), "placement"),
  requirement: requireRow(row.requirement, "submission"),
  documentSubmissionVersions: row.documentSubmissionVersions.map((version) => ({
    ...version,
    file: requireRow(version.file, "submission"),
  })),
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

const readSubmission = async (client: TransactionClient, slug: string) => {
  const record = await submissionQuery(client).where({ slug }).first();

  if (record === null) {
    throw notFoundError("submission");
  }

  const decoded = decodeRowResult(
    workflowSubmissionRecordSchema,
    normalizeSubmissionRow(record)
  );

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed(decoded.success);
};

const findSubmissionFor = async (
  client: TransactionClient,
  input: { placementId: bigint; requirementSlug: string }
) => {
  const record = await submissionQuery(client)
    .where((x) =>
      and(
        x.placementId.eq(input.placementId),
        x.requirement.some((r) => r.slug.eq(input.requirementSlug))
      )
    )
    .orderBy((x) => x.createdAt.desc())
    .first();

  if (record === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(
    workflowSubmissionRecordSchema,
    normalizeSubmissionRow(record)
  );

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed(decoded.success);
};

const narrativeStatusOf: (status: string) => NarrativeStatus = (status) => {
  if (status === "approved") {
    return "accepted";
  }

  if (status === "needs_revision" || status === "rejected") {
    return "returned";
  }

  return "in_review";
};

const toNarrativeRow = (record: SubmissionRecord, approvedMinutes: number) => {
  const status = narrativeStatusOf(record.status);

  const latest = Math.max(
    0,
    ...record.documentSubmissionVersions.map((version) => version.versionNo)
  );

  const accepted = status === "accepted";

  return Result.succeed({
    decidedAt: record.reviewedAt?.toISOString() ?? null,
    documentId: record.documentSubmissionVersions.at(-1)?.file.slug ?? "",
    id: record.slug,
    recordedMinutes: accepted ? approvedMinutes : null,
    returnReason: status === "returned" ? record.reviewFeedback : null,
    revision: latest,
    status,
    submittedAt: (record.submittedAt ?? record.createdAt).toISOString(),
    targetMinutes: accepted ? targetMinutesOf(record.placement) : null,
  });
};

const warStatusOf: (status: string) => WarSubmissionStatus = (status) => {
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
      const status = warStatusOf(record.status);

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

const weeklyQuery = (client: TransactionClient) =>
  client.orm.public.WeeklyReport.select(
    "dayStatuses",
    "id",
    "reviewFeedback",
    "reviewedAt",
    "reviewedById",
    "slug",
    "status",
    "submittedAt",
    "updatedAt",
    "weekEndDate",
    "weekStartDate"
  )
    .include("placement", (p) =>
      p
        .select(
          "adviserId",
          "confirmedAt",
          "id",
          "officialStartDate",
          "programId",
          "sectionId",
          "slug"
        )
        .include("enrollment", (e) => e.select("termId"))
        .include("student", (s) => s.select("email", "id", "name"))
    )
    .include("supportingFile", (f) => f.select(...fileFields))
    .include("versions", (v) =>
      v
        .select("revision")
        .orderBy((x) => x.revision.desc())
        .limit(1)
    );

type WeeklyQueryRecord = ResultType<ReturnType<typeof weeklyQuery>>;

const weekMinutesIn = async (
  client: TransactionClient,
  input: { placementId: bigint; weekEnd: Date; weekStart: Date }
) => {
  const rawRows = await client.orm.public.TimeRecord.select(
    "breakMinutes",
    "renderedMinutes",
    "timeIn",
    "timeOut"
  )
    .where((x) =>
      and(
        x.placementId.eq(input.placementId),
        x.status.eq("approved"),
        x.workDate.gte(asDateOnly(input.weekStart)),
        x.workDate.lte(asDateOnly(input.weekEnd))
      )
    )
    .all();

  return Result.map(
    Result.all(rawRows.map((row) => decodeRowResult(draftTimeRowSchema, row))),
    (rows) => rows.reduce((total, row) => total + netOf(row), 0)
  );
};

const plannedWeekMinutesIn = async (
  client: TransactionClient,
  input: { placementId: bigint; weekEnd: Date; weekStart: Date }
) => {
  const rawRows = await client.orm.public.TimeRecord.select(
    "breakMinutes",
    "renderedMinutes",
    "timeIn",
    "timeOut"
  )
    .where((x) =>
      and(
        x.placementId.eq(input.placementId),
        x.status.in(["approved", "draft", "needs_revision", "submitted"]),
        x.workDate.gte(asDateOnly(input.weekStart)),
        x.workDate.lte(asDateOnly(input.weekEnd))
      )
    )
    .all();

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

type DecideNarrativeInput = Parameters<
  RecordsWorkflowRepositoryContract["decideNarrative"]
>[0];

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

  const review = await tx.orm.public.Placement.select(
    "narrativePrecheck",
    "narrativeRecordedAt"
  ).firstOrThrow({ id: placement.id });

  if (
    placement.status !== "active" ||
    review.narrativeRecordedAt !== null ||
    (review.narrativePrecheck === "disabled" && input.decision === "accept")
  ) {
    throw conflictError("report_holds_decision");
  }

  await tx.orm.public.NarrativeReview.create({
    placementId: placement.id,
    adviserId: actorId,
    action: input.decision,
    revision: latestRevisionOf(record),
    feedback: input.reason || null,
    reviewedAt: now,
  });

  if (input.decision === "return") {
    await tx.orm.public.DocumentSubmission.where({ id: record.id }).updateFirst(
      {
        reviewFeedback: input.reason,
        reviewedAt: now,
        reviewedById: actorId,
        status: "needs_revision",
      }
    );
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

  await tx.orm.public.DocumentSubmission.where({ id: record.id }).updateFirst({
    approvedVersionId: latestVersion?.id ?? null,
    reviewFeedback: null,
    reviewedAt: now,
    reviewedById: actorId,
    status: "approved",
  });
  await tx.orm.public.Placement.where({ id: placement.id }).updateFirst({
    narrativePrecheckedAt: now,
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

type DecideWarInput = Parameters<
  RecordsWorkflowRepositoryContract["decideWar"]
>[0];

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

  const workedRows = await tx.orm.public.TimeRecord.select("workDate")
    .where((x) =>
      and(
        x.placementId.eq(record.placement.id),
        x.status.neq("voided"),
        x.workDate.gte(asDateOnly(record.weekStartDate)),
        x.workDate.lte(asDateOnly(record.weekEndDate))
      )
    )
    .all();

  return warRestProblem({
    officialStartDate: effectiveStart,
    statuses,
    upperDate: manilaDateOnly(now),
    weekEnd: utcToDateOnly(record.weekEndDate),
    weekStart: utcToDateOnly(record.weekStartDate),
    workedDates: workedRows.map((row) => asDateOnly(row.workDate)),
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

  await tx.orm.public.WeeklyReport.where({ id: input.record.id }).updateFirst({
    reviewFeedback: input.reason,
    reviewedAt: input.now,
    reviewedById: actorId,
    status: "needs_revision",
  });
  await tx.orm.public.TimeRecord.where((x) =>
    and(
      x.placementId.eq(placementId),
      x.status.in(["draft", "needs_revision", "submitted"]),
      x.workDate.gte(asDateOnly(input.record.weekStartDate)),
      x.workDate.lte(asDateOnly(input.record.weekEndDate))
    )
  ).updateAndCount({
    reviewReason: input.reason,
    reviewedAt: input.now,
    reviewedById: actorId,
    status: "needs_revision",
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

  const current = await tx.orm.public.Placement.select(
    "deployedAt",
    "officialStartDate",
    "status"
  ).first({ id: placementId });

  if (current === null) {
    return;
  }

  let officialStartDate = asOptionalDate(current.officialStartDate);

  if (officialStartDate === null) {
    const firstDuty = await tx.orm.public.TimeRecord.select("workDate")
      .where((x) =>
        and(
          x.placementId.eq(placementId),
          x.status.eq("approved"),
          x.workDate.gte(asDateOnly(input.record.weekStartDate)),
          x.workDate.lte(asDateOnly(input.record.weekEndDate))
        )
      )
      .orderBy([(x) => x.workDate.asc(), (x) => x.timeIn.asc()])
      .first();

    officialStartDate =
      firstDuty === null
        ? input.record.weekStartDate
        : asDate(firstDuty.workDate);
  }

  const status =
    current.status === "pending_requirements" ||
    current.status === "pending_deployment"
      ? "active"
      : current.status;

  const data: PlacementDeploymentUpdate = {};

  if (current.deployedAt === null) {
    data.deployedAt = input.now;
  }

  if (current.officialStartDate === null) {
    data.officialStartDate = asDateOnly(officialStartDate);
  }

  if (status !== current.status) {
    data.status = "active";
  }

  if (Object.keys(data).length > 0) {
    await tx.orm.public.Placement.where({ id: placementId }).updateFirst(data);
  }
};

const approveWarTx = async (
  tx: TransactionClient,
  input: { actor: Actor; now: Date; record: WorkflowWeeklyRecord }
) => {
  const actorId = actorBigInt(input.actor);
  const placementId = input.record.placement.id;

  await tx.orm.public.WeeklyReport.where({ id: input.record.id }).updateFirst({
    reviewFeedback: null,
    reviewedAt: input.now,
    reviewedById: actorId,
    status: "approved",
  });
  await tx.orm.public.TimeRecord.where((x) =>
    and(
      x.placementId.eq(placementId),
      x.status.in(["draft", "needs_revision", "submitted"]),
      x.workDate.gte(asDateOnly(input.record.weekStartDate)),
      x.workDate.lte(asDateOnly(input.record.weekEndDate))
    )
  ).updateAndCount({
    reviewedAt: input.now,
    reviewedById: actorId,
    status: "approved",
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
  const recordRow = await weeklyQuery(tx)
    .where({ slug: input.submissionId })
    .first();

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
    await weeklyQuery(tx).firstOrThrow({ id: record.id })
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

  const overlapRow = await tx.orm.public.WeeklyReport.select("weekStartDate")
    .where((x) =>
      and(
        x.placementId.eq(placement.id),
        x.weekEndDate.gte(asDateOnly(weekStart)),
        x.weekStartDate.lte(asDateOnly(weekEnd))
      )
    )
    .first();

  const overlapDecoded =
    overlapRow === null
      ? Result.succeed(null)
      : decodeRowResult(weekStartDateRowSchema, {
          weekStartDate: asDate(overlapRow.weekStartDate),
        });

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
    tx.orm.public.WeeklyReport.select("id", "slug", "status")
      .where({
        placementId: placement.id,
        weekStartDate: asDateOnly(weekStart),
      })
      .first(),
    tx.orm.public.TimeRecord.select("id")
      .where((x) =>
        and(
          x.placementId.eq(placement.id),
          x.status.in(["submitted", "approved", "rejected"]),
          x.workDate.gte(asDateOnly(weekStart)),
          x.workDate.lte(asDateOnly(weekEnd))
        )
      )
      .first(),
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
      ? await tx.orm.public.WeeklyReport.select("id", "slug").create({
          placementId: placement.id,
          slug: randomUUID(),
          status: "draft",
          studentId,
          summary,
          weekEndDate: asDateOnly(weekEnd),
          weekStartDate: asDateOnly(weekStart),
        })
      : await tx.orm.public.WeeklyReport.where({ id: existing.id })
          .select("id", "slug")
          .updateFirst({
            status: "draft",
            summary,
            weekEndDate: asDateOnly(weekEnd),
          });

  const weeklyDecoded = decodeRowResult(idSlugRowSchema, weeklyRow);

  if (Result.isFailure(weeklyDecoded)) {
    return Result.fail(weeklyDecoded.failure);
  }

  const weekly = weeklyDecoded.success;

  await tx.orm.public.TimeRecord.where((x) =>
    and(
      x.placementId.eq(placement.id),
      x.status.in(["draft", "needs_revision"]),
      x.workDate.gte(asDateOnly(weekStart)),
      x.workDate.lte(asDateOnly(weekEnd))
    )
  ).deleteAndCount();

  const createdDayResults = await Promise.all(
    input.days.map(async (day) => {
      const workDate = dateOnly(new Date(day.workDate));

      const journalRow = await tx.orm.public.DailyJournal.select("id").upsert({
        create: {
          accomplishments: day.accomplishments.trim(),
          journalDate: asDateOnly(workDate),
          placementId: placement.id,
          slug: randomUUID(),
          status: "saved",
          studentId,
        },
        update: {
          accomplishments: day.accomplishments.trim(),
          status: "saved",
        },
        conflictOn: ["placementId", "journalDate"],
      });

      const journalDecoded = decodeRowResult(idRowSchema, journalRow);

      if (Result.isFailure(journalDecoded)) {
        return Result.fail(journalDecoded.failure);
      }

      const journal = journalDecoded.success;

      const times = dayTimes(day);

      const createdRow = await tx.orm.public.TimeRecord.select("slug").create({
        breakMinutes: times.breakMinutes,
        journalId: journal.id,
        placementId: placement.id,
        renderedMinutes: day.netMinutes,
        slug: randomUUID(),
        status: "draft",
        studentId,
        timeIn: times.timeIn,
        timeOut: times.timeOut,
        workDate: asDateOnly(workDate),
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
    await tx.orm.public.File.where({ id: file.id }).updateFirst({
      checksumSha256: contentSha256,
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
    weeklyQuery(tx)
      .where((x) =>
        and(
          x.placementId.eq(placementId),
          x.supportingFile.some((f) => f.checksumSha256.eq(checksum))
        )
      )
      .orderBy((x) => x.submittedAt.desc())
      .first(),
    tx.orm.public.WeeklyReport.select("weekStartDate")
      .where((x) =>
        and(
          x.placementId.eq(placementId),
          x.weekEndDate.gte(asDateOnly(weekStart)),
          x.weekStartDate.lte(asDateOnly(weekEnd))
        )
      )
      .first(),
    tx.orm.public.WeeklyReport.select("dayStatuses", "id", "status", "summary")
      .where({
        placementId,
        weekStartDate: asDateOnly(weekStart),
      })
      .first(),
  ]);

  return Result.all({
    duplicate:
      duplicateRow === null
        ? Result.succeed(null)
        : decodeWeeklyRow(duplicateRow),
    overlap:
      overlapRow === null
        ? Result.succeed(null)
        : decodeRowResult(weekStartDateRowSchema, {
            weekStartDate: asDate(overlapRow.weekStartDate),
          }),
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
  const timeRows = await tx.orm.public.TimeRecord.select(
    "breakMinutes",
    "renderedMinutes",
    "slug",
    "status",
    "timeIn",
    "timeOut",
    "workDate"
  )
    .where((x) =>
      and(
        x.placementId.eq(placement.id),
        x.status.neq("voided"),
        x.workDate.gte(asDateOnly(weekStart)),
        x.workDate.lte(asDateOnly(weekEnd))
      )
    )
    .all();

  const records = Result.all(
    timeRows.map((row) =>
      timeRecordRowOf({ ...row, workDate: asDate(row.workDate) })
    )
  );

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
      ? await weeklyQuery(tx).create({
          placementId: placement.id,
          slug: randomUUID(),
          status: "submitted",
          studentId,
          submittedAt: now,
          summary: "",
          supportingFileId: file.id,
          weekEndDate: asDateOnly(weekEnd),
          weekStartDate: asDateOnly(weekStart),
        })
      : await weeklyQuery(tx).where({ id: existing.id }).updateFirst({
          reviewFeedback: null,
          reviewedAt: null,
          reviewedById: null,
          status: "submitted",
          submittedAt: now,
          supportingFileId: file.id,
        });

  const weeklyDecoded = decodeWeeklyRow(requireRow(weeklyRow, "signed_report"));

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

  const createdRow = await tx.orm.public.DocumentSubmission.select(
    "id",
    "slug"
  ).create({
    placementId: placement.id,
    requirementId,
    slug: randomUUID(),
    status: "submitted",
    studentId,
    submittedAt: now,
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
  const recipient = await tx.orm.public.Placement.select("narrativeRecordedAt")
    .include("adviser", (a) => a.select("id", "email"))
    .firstOrThrow({ id: placement.id });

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

  const consumed = await tx.orm.public.NarrativeDraft.where({
    placementId: placement.id,
    fileId: file.id,
  }).deleteAndCount();

  if (consumed !== 1) {
    return Result.succeed(null);
  }

  const termId = placement.enrollment?.termId ?? null;

  const prior = await tx.orm.public.Requirement.select("slug")
    .where((x) =>
      and(
        x.name.eq("Narrative report"),
        x.scopeProgramId.eq(placement.programId),
        x.scopeSectionId.eq(placement.sectionId),
        x.scopeTermId.eq(termId),
        x.slug.like("narrative-report-%"),
        x.stage.eq("completion"),
        x.status.eq("active"),
        x.isCurrent.eq(true)
      )
    )
    .first();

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

  await tx.orm.public.DocumentSubmission.where({ id: existing.id }).updateFirst(
    {
      reviewFeedback: null,
      reviewedAt: null,
      reviewedById: null,
      status: "submitted",
      submittedAt: now,
    }
  );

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
  const placementRow = await placementQuery(client)
    .where({ slug: input.placementId })
    .first();

  if (placementRow === null) {
    return Result.succeed(null);
  }

  const placementDecoded = decodeRowResult(
    workflowPlacementRecordSchema,
    requireRow(normalizePlacementDates(placementRow), "placement")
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

  const rawDrafts = await client.orm.public.TimeRecord.select(
    "breakMinutes",
    "renderedMinutes",
    "timeIn",
    "timeOut"
  )
    .where({ placementId: placement.id, status: "draft" })
    .all();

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
  let placementPredicate: PlacementPredicate;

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

    placementPredicate = scoped;
    statuses.splice(0, statuses.length, "submitted", "under_review");
  } else if (input.actor.role === "student") {
    if (actorId === null) {
      return Result.succeed([]);
    }

    placementPredicate = (p) => p.studentId.eq(actorId);
  } else {
    return Result.succeed([]);
  }

  const rawRecords = await submissionQuery(client)
    .where((x) =>
      and(
        x.requirement.some((r) => r.slug.like("narrative-report%")),
        x.status.in(statuses)
      )
    )
    .with((q) => q.where((x) => x.placement.some(placementPredicate)))
    .orderBy((x) => x.submittedAt.asc())
    .all();

  const recordsDecoded = Result.all(
    rawRecords.map((row) =>
      decodeRowResult(
        workflowSubmissionRecordSchema,
        normalizeSubmissionRow(row)
      )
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
  const recordRow = await tx.orm.public.WeeklyReport.select(
    "id",
    "slug",
    "status",
    "weekEndDate",
    "weekStartDate"
  )
    .include("placement", (p) =>
      p
        .select(
          "adviserId",
          "confirmedAt",
          "id",
          "officialStartDate",
          "programId",
          "sectionId",
          "slug",
          "status"
        )
        .include("enrollment", (e) => e.select("termId"))
        .include("student", (s) => s.select("email", "id", "name"))
    )
    .where({ slug: input.submissionId })
    .first();

  if (
    recordRow === null ||
    recordRow.placement === null ||
    recordRow.placement.student === null
  ) {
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

  const weekStartDate = asDate(recordRow.weekStartDate);
  const weekEndDate = asDate(recordRow.weekEndDate);

  const weekNumber = placementWeekNumber({
    confirmedAt: recordRow.placement.confirmedAt,
    officialStartDate: asOptionalDate(recordRow.placement.officialStartDate),
    weekStartDate,
  });

  await tx.orm.public.WeeklyReport.where({ id: recordRow.id }).updateFirst({
    reviewFeedback: reason,
    reviewedAt: now,
    reviewedById: actorId,
    status: "needs_revision",
  });

  const resettableStatuses =
    recordRow.status === "approved"
      ? (["approved", "submitted", "draft", "needs_revision"] as const)
      : (["submitted", "draft", "needs_revision"] as const);

  const { placement } = recordRow;

  await tx.orm.public.TimeRecord.where((x) =>
    and(
      x.placementId.eq(placement.id),
      x.status.in([...resettableStatuses]),
      x.workDate.gte(asDateOnly(weekStartDate)),
      x.workDate.lte(asDateOnly(weekEndDate))
    )
  ).updateAndCount({
    reviewReason: reason,
    reviewedAt: now,
    reviewedById: actorId,
    status: "needs_revision",
  });

  events.audits.push({
    action: "weekly_report.reopen",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: {
      previousStatus: recordRow.status,
      weekNumber,
      weekStart: weekStartDate.toISOString(),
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

  const updated = await weeklyQuery(tx).firstOrThrow({ id: recordRow.id });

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

const warQueuePage = (input: { limit?: number; offset?: number }) => {
  if (input.limit === undefined) {
    return null;
  }

  return {
    limit:
      Number.isInteger(input.limit) && input.limit > 0
        ? Math.min(input.limit, 100)
        : 100,
    offset:
      input.offset !== undefined &&
      Number.isSafeInteger(input.offset) &&
      input.offset > 0
        ? input.offset
        : 0,
  };
};

const listWarQueueFor = async (
  client: TransactionClient,
  input: WorkflowInput<"listWarQueue">
) => {
  const actorId = actorBigInt(input.actor);
  let placementPredicate: PlacementPredicate;

  if (input.actor.role === "adviser") {
    if (actorId === null) {
      return Result.succeed([]);
    }

    const scoped = await activeAdviserPlacementWhere(client, actorId);

    if (scoped === null) {
      return Result.succeed([]);
    }

    placementPredicate = scoped;
  } else if (input.actor.role === "student") {
    if (actorId === null) {
      return Result.succeed([]);
    }

    placementPredicate = (p) => p.studentId.eq(actorId);
  } else {
    return Result.succeed([]);
  }

  const page = warQueuePage(input);

  const rawRecords = await weeklyQuery(client)
    .where({ status: "submitted" })
    .with((q) => q.where((x) => x.placement.some(placementPredicate)))
    .orderBy((x) => x.submittedAt.asc())
    .with((q) =>
      page === null ? undefined : q.limit(page.limit).offset(page.offset)
    )
    .all();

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

  const rawRecords = await client.orm.public.WeeklyReport.select(
    "slug",
    "status",
    "updatedAt",
    "weekEndDate",
    "weekStartDate"
  )
    .where({ placementId: placement.id })
    .orderBy((x) => x.weekStartDate.asc())
    .all();

  const recordsDecoded = Result.all(
    rawRecords.map((row) =>
      decodeRowResult(warReportListRowSchema, {
        ...row,
        weekEndDate: asDate(row.weekEndDate),
        weekStartDate: asDate(row.weekStartDate),
      })
    )
  );

  if (Result.isFailure(recordsDecoded)) {
    return Result.fail(recordsDecoded.failure);
  }

  const rawTimeRows = await client.orm.public.TimeRecord.select(
    "breakMinutes",
    "renderedMinutes",
    "slug",
    "timeIn",
    "timeOut",
    "workDate"
  )
    .where((x) => and(x.placementId.eq(placement.id), x.status.neq("voided")))
    .orderBy((x) => x.workDate.asc())
    .all();

  const timeRowsDecoded = Result.all(
    rawTimeRows.map((row) =>
      decodeRowResult(warReportTimeRowSchema, {
        ...row,
        workDate: asDate(row.workDate),
      })
    )
  );

  if (Result.isFailure(timeRowsDecoded)) {
    return Result.fail(timeRowsDecoded.failure);
  }

  const rawJournals = await client.orm.public.DailyJournal.select(
    "accomplishments",
    "journalDate"
  )
    .where({ deletedAt: null, placementId: placement.id })
    .all();

  const journalsDecoded = Result.all(
    rawJournals.map((row) =>
      decodeRowResult(warReportJournalRowSchema, {
        ...row,
        journalDate: asDate(row.journalDate),
      })
    )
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

  const recordRow = await tx.orm.public.WeeklyReport.select(
    "id",
    "slug",
    "status"
  )
    .where({
      placementId: placement.id,
      weekStartDate: asDateOnly(weekStart),
    })
    .first();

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

  await tx.orm.public.TimeRecord.where((x) =>
    and(
      x.placementId.eq(placement.id),
      x.status.in(["draft", "needs_revision"]),
      x.workDate.gte(asDateOnly(weekStart)),
      x.workDate.lte(asDateOnly(endOfWeek(weekStart)))
    )
  ).deleteAndCount();
  await tx.orm.public.WeeklyReport.where({ id: record.id }).deleteFirst();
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
    const ownedRow = await tx.orm.public.DailyJournal.select("id")
      .where({ deletedAt: null, slug: entryId, studentId })
      .first();

    if (ownedRow === null) {
      throw notFoundError("note");
    }

    const ownedDecoded = decodeRowResult(idRowSchema, ownedRow);

    if (Result.isFailure(ownedDecoded)) {
      return Result.fail(ownedDecoded.failure);
    }

    const updatedRow = await tx.orm.public.DailyJournal.select(
      "accomplishments",
      "journalDate",
      "slug",
      "updatedAt"
    )
      .where({ id: ownedDecoded.success.id })
      .updateFirst({
        accomplishments: input.body,
        journalDate: asDateOnly(journalDate),
        status: "saved",
      });

    if (updatedRow === null) {
      throw notFoundError("note");
    }

    return Result.map(
      decodeRowResult(warJournalRowSchema, {
        ...updatedRow,
        journalDate: asDate(updatedRow.journalDate),
      }),
      (updated) => ({
        body: updated.accomplishments,
        entryDate: updated.journalDate.toISOString(),
        id: updated.slug,
        updatedAt: updated.updatedAt.toISOString(),
      })
    );
  }

  const savedRow = await tx.orm.public.DailyJournal.select(
    "accomplishments",
    "journalDate",
    "slug",
    "updatedAt"
  ).upsert({
    create: {
      accomplishments: input.body,
      journalDate: asDateOnly(journalDate),
      placementId: placement.id,
      slug: randomUUID(),
      status: "saved",
      studentId,
    },
    update: { accomplishments: input.body, status: "saved" },
    conflictOn: ["placementId", "journalDate"],
  });

  return Result.map(
    decodeRowResult(warJournalRowSchema, {
      ...savedRow,
      journalDate: asDate(savedRow.journalDate),
    }),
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

  const { documentId } = input;

  if (input.lock) {
    await db.orm.public.Placement.where({ slug: input.placementId })
      .forUpdate()
      .first();
  }

  const placement = await db.orm.public.Placement.select(
    "adviserId",
    "applicationId",
    "carryOverMinutes",
    "companyId",
    "confirmedAt",
    "enrollmentId",
    "externalRequestId",
    "id",
    "narrativeApprovedAt",
    "narrativePrecheck",
    "narrativePrecheckedAt",
    "narrativeRecordedAt",
    "officialCompletionDate",
    "officialStartDate",
    "programId",
    "requiredHoursSnapshot",
    "sectionId",
    "slug",
    "source",
    "status",
    "studentId",
    "supervisorName"
  )
    .include("adviser", (a) => a.select("id", "name"))
    .include("application", (a) => a.select("slug"))
    .include("company", (c) => c.select("registeredName", "slug"))
    .include("enrollment", (e) =>
      e.select("id", "programId", "sectionId", "termId")
    )
    .include("program", (p) =>
      p.select("abbreviation", "id", "institutionId", "requiredHoursDefault")
    )
    .include("section", (s) => s.select("generatedName", "id"))
    .include("student", (s) => s.select("email", "id", "name"))
    .include("narrativeReviews", (r) =>
      r.combine({
        total: r
          .where((row) => row.action.in(["record", "approve", "revise"]))
          .count(),
        page: r
          .orderBy((row) => row.id.desc())
          .offset(skip)
          .limit(26),
      })
    )
    .include("documentSubmissions", (s) =>
      s
        .select("id", "slug", "status")
        .where((row) =>
          row.requirement.some((req) => req.slug.like("narrative-report-%"))
        )
        .orderBy((row) => row.id.desc())
        .limit(1)
        .include("documentSubmissionVersions", (v) =>
          v
            .select("createdAt", "versionNo")
            .orderBy((row) => row.versionNo.desc())
            .offset(skip)
            .limit(26)
            .with(
              (q) =>
                documentId !== undefined &&
                q.where((row) => row.file.some((f) => f.slug.eq(documentId)))
            )
            .include("file", (f) => f.select("slug", "originalFilename"))
        )
    )
    .where({ slug: input.placementId })
    .first();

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

  return await db.orm.public.DocumentSubmissionVersion.select("versionNo")
    .where({ submissionId })
    .orderBy((x) => x.versionNo.desc())
    .first();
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
  const pending = await db.orm.public.DocumentSubmission.select("id")
    .include("documentSubmissionVersions", (v) =>
      v
        .select("id")
        .orderBy((x) => x.versionNo.desc())
        .limit(1)
    )
    .where((x) =>
      and(
        x.placementId.eq(placementId),
        x.requirement.some((r) => r.slug.like("narrative-report-%")),
        x.status.in(["submitted", "under_review"])
      )
    )
    .orderBy((x) => x.id.desc())
    .first();

  if (!pending) {
    return;
  }

  await db.orm.public.DocumentSubmission.where({ id: pending.id }).updateFirst({
    status: "approved",
    approvedVersionId: pending.documentSubmissionVersions[0]?.id ?? null,
    reviewedAt: now,
    reviewedById: adviserId,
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
        const row = await db.orm.public.WeeklyReport.include("placement", (p) =>
          p.select("slug")
        )
          .where({ slug })
          .first();

        return Result.succeed(
          row === null ? null : requireRow(row.placement, "placement").slug
        );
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

            const entryRow = await tx.orm.public.DailyJournal.select(
              "id",
              "slug"
            )
              .where({ deletedAt: null, slug: input.entryId, studentId })
              .first();

            if (entryRow === null) {
              throw notFoundError("note");
            }

            const entryDecoded = decodeRowResult(idSlugRowSchema, entryRow);

            if (Result.isFailure(entryDecoded)) {
              return Result.fail(entryDecoded.failure);
            }

            const entry = entryDecoded.success;

            await tx.orm.public.DailyJournal.where({
              id: entry.id,
            }).updateFirst({ deletedAt: new Date(), deletedById: studentId });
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

        const rawEntries = await db.orm.public.DailyJournal.select(
          "accomplishments",
          "journalDate",
          "slug",
          "updatedAt"
        )
          .where({ deletedAt: null, studentId })
          .orderBy([(x) => x.journalDate.desc(), (x) => x.createdAt.desc()])
          .all();

        return Result.all(
          rawEntries.map((row) =>
            Result.map(
              decodeRowResult(warJournalRowSchema, {
                ...row,
                journalDate: asDate(row.journalDate),
              }),
              (entry) => ({
                body: entry.accomplishments,
                entryDate: entry.journalDate.toISOString(),
                id: entry.slug,
                updatedAt: entry.updatedAt.toISOString(),
              })
            )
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
          const row = await db.orm.public.File.select(
            "mimeType",
            "originalFilename",
            "scanStatus",
            "storageKey",
            "uploadedById"
          )
            .where({ slug: input.documentId })
            .first();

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

        if (placement.student === null) {
          throw notFoundError("placement");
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
          physicalRevision: placement.narrativeReviews.total,
          needsRedelivery:
            placement.narrativeReviews.total > 0 &&
            placement.narrativeRecordedAt === null,
          returned: submission?.status === "needs_revision",
          submissionId: submission?.slug ?? null,
          historyPage,
          hasOlder:
            versions.length > 25 || placement.narrativeReviews.page.length > 25,
          revision: latest?.versionNo ?? 0,
          files: versions.slice(0, 25).map((row) => {
            const file = requireRow(row.file, "submission");

            return {
              documentId: file.slug,
              fileName: file.originalFilename,
              revision: row.versionNo,
              submittedAt: row.createdAt.toISOString(),
            };
          }),
          history: placement.narrativeReviews.page.slice(0, 25).map((row) => ({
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

        const placement = await db.orm.public.Placement.select(
          "id",
          "narrativeRecordedAt"
        )
          .include("student", (s) => s.select("id", "email"))
          .where({ slug: input.placementId })
          .firstOrThrow();

        if (placement.student === null) {
          throw notFoundError("placement");
        }

        const review = await db.orm.public.NarrativeReview.create({
          placementId: placement.id,
          adviserId,
          action,
          revision: input.revision || null,
          feedback: input.feedback || null,
          reviewedAt: now,
        });

        await db.orm.public.Placement.where((x) =>
          and(
            x.id.eq(placement.id),
            x.adviserId.eq(adviserId),
            x.status.eq("active"),
            x.narrativeApprovedAt.isNull()
          )
        ).updateFirst(
          mode
            ? { narrativePrecheck: action }
            : receiptData(action, placement.narrativeRecordedAt, now)
        );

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
        const placement = await db.orm.public.Placement.select("status")
          .include("narrativeDraft", (d) =>
            d.include("file", (f) => f.select("slug", "originalFilename"))
          )
          .include("documentSubmissions", (s) =>
            s
              .select("status")
              .where((row) =>
                row.requirement.some((r) => r.slug.like("narrative-report-%"))
              )
              .orderBy((row) => row.id.desc())
              .limit(1)
          )
          .where({
            slug: input.placementId,
            studentId: requireBigInt(input.actorId, "student_record_missing"),
          })
          .first();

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

        const placement = await db.orm.public.Placement.select("id")
          .where((x) =>
            and(
              x.slug.eq(input.placementId),
              x.studentId.eq(studentId),
              x.status.eq("active"),
              x.narrativeRecordedAt.isNull(),
              x.documentSubmissions.none((s) =>
                and(
                  s.requirement.some((r) => r.slug.like("narrative-report-%")),
                  s.status.notIn(["approved", "needs_revision", "rejected"])
                )
              )
            )
          )
          .first();

        if (!placement) {
          return Result.succeed(null);
        }

        const file = await db.orm.public.File.select("id", "slug")
          .where({ slug: input.fileSlug, uploadedById: studentId })
          .firstOrThrow();

        await db.orm.public.NarrativeDraft.upsert({
          create: { placementId: placement.id, fileId: file.id },
          update: { fileId: file.id },
          conflictOn: ["placementId"],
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
