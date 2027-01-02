import { createHash, randomUUID } from "node:crypto";

import { and, or } from "@catalyst-v2/db";
import type { CreateInput } from "@catalyst-v2/db";
import type { ApplicationStatus as DbApplicationStatus } from "@catalyst-v2/db/enums";
import type { Contract } from "@catalyst-v2/db/generated8";
import type { ApplicationError } from "@core/modules/applications/application/application-errors";
import {
  applicationConflictError,
  applicationNotFoundError,
  applicationValidationError,
} from "@core/modules/applications/application/application-errors";
import type {
  ApplicationAuditEvent,
  ApplicationNoticeRecipient,
  CancelledInterviewNoticeFacts,
  InterviewNoticeFacts,
} from "@core/modules/applications/application/ports/applications-ports";
import type {
  InterviewRoundSummary,
  InterviewRoundWarnings,
  InterviewRescheduleRequestSummary,
} from "@core/modules/applications/domain/application";
import type {
  InterviewMode,
  InterviewRescheduleStatus,
} from "@core/modules/applications/domain/application-policy";
import {
  interviewAttendanceOutcomes,
  interviewCancellationKinds,
  interviewInstructionsMaxLength,
  interviewLocationMaxLength,
  interviewModes,
  interviewPhoneContactMaxLength,
  interviewRescheduleStatuses,
  interviewTitleMaxLength,
  interviewVideoLinkMaxLength,
  reasonMaxLength,
  reasonMinLength,
} from "@core/modules/applications/domain/application-policy";
import {
  interviewDurationValue,
  interviewRescheduleOpen,
  intervalsOverlap,
  reminderLeadTimesFor,
  requestedInterviewDuration,
} from "@core/modules/applications/domain/interview";
import type { AuditMetadata } from "@core/modules/audit/audit.public";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { Effect, Option, Predicate, Result, Schema } from "effect";

import type { TransactionClient } from "./student-shared";
import { slugOrIdWhere } from "./student-shared";

export type InterviewTransactionClient = TransactionClient;

type InterviewFailure = RowDecodeError | ApplicationError;

type InterviewResult<A> = Result.Result<A, InterviewFailure>;

const nullableDate = Schema.NullOr(Schema.Date);
const nullableString = Schema.NullOr(Schema.String);
const nullableBigInt = Schema.NullOr(Schema.BigInt);
const nullableFinite = Schema.NullOr(Schema.Finite);

const termsTitleSchema = Schema.Struct({ title: Schema.String });

const termsTitleOf = (value: unknown) => {
  const decoded = Schema.decodeUnknownOption(termsTitleSchema)(value);

  return Option.isSome(decoded) ? decoded.value.title : null;
};

const rescheduleRequestRowSchema = Schema.Struct({
  alternativeDurationMinutes: nullableFinite,
  alternativeStartsAt: nullableDate,
  applicationId: Schema.BigInt,
  createdAt: Schema.Date,
  decidedAt: nullableDate,
  decidedById: nullableBigInt,
  decisionReason: nullableString,
  id: Schema.BigInt,
  interviewId: Schema.BigInt,
  proposedDurationMinutes: nullableFinite,
  proposedStartsAt: nullableDate,
  reason: Schema.String,
  requestedById: nullableBigInt,
  requestedByRole: Schema.String,
  slug: Schema.String,
  status: Schema.Literals(interviewRescheduleStatuses),
  updatedAt: Schema.Date,
});

const interviewRoundRowSchema = Schema.Struct({
  applicationId: Schema.BigInt,
  attendanceNote: nullableString,
  attendanceOutcome: Schema.NullOr(
    Schema.Literals(interviewAttendanceOutcomes)
  ),
  attendanceRecordedAt: nullableDate,
  attendanceRecordedById: nullableBigInt,
  cancelKind: Schema.NullOr(Schema.Literals(interviewCancellationKinds)),
  cancelReason: nullableString,
  cancelledAt: nullableDate,
  createdAt: Schema.Date,
  createdById: nullableBigInt,
  durationMinutes: Schema.Finite,
  id: Schema.BigInt,
  instructions: nullableString,
  location: nullableString,
  mode: Schema.Literals(interviewModes),
  originalDurationMinutes: Schema.Finite,
  originalStartsAt: Schema.Date,
  phoneContact: nullableString,
  rescheduleRequests: Schema.Array(rescheduleRequestRowSchema),
  roundNumber: Schema.Finite,
  rsvpAt: nullableDate,
  scheduleVersion: Schema.Finite,
  slug: Schema.String,
  startsAt: Schema.Date,
  title: nullableString,
  updatedAt: Schema.Date,
  videoLink: nullableString,
});

export type InterviewRescheduleRequestRecord = Schema.Schema.Type<
  typeof rescheduleRequestRowSchema
>;

export type InterviewRoundRecord = Schema.Schema.Type<
  typeof interviewRoundRowSchema
>;

export interface InterviewApplicationFacts {
  readonly companyId: bigint;
  readonly companyName: string;
  readonly companySlug: string;
  readonly id: bigint;
  readonly postingId: bigint;
  readonly postingSlug: string;
  readonly role: string;
  readonly status: DbApplicationStatus;
  readonly studentEmail: string;
  readonly studentId: bigint;
  readonly studentName: string;
  readonly termsTitle: string | null;
}

export type CancelledInterviewNotice = Omit<
  CancelledInterviewNoticeFacts,
  "cancelKind"
> & {
  readonly cancelKind: InterviewCancellationKindValue;
};

type InterviewCancellationKindValue =
  | "withdrawal"
  | "rejection"
  | "competing_closure"
  | "takedown"
  | "vacancy"
  | "representative";

export interface InterviewMutationOutcome {
  readonly previousInterview?:
    | { durationMinutes: number; title: string | null; scheduledAt: string }
    | undefined;
  readonly applicationId: string;
  readonly auditEvents: readonly ApplicationAuditEvent[];
  readonly interview: InterviewRoundSummary;
  readonly notice: InterviewNoticeFacts;
}

export interface InterviewDecisionOutcome extends InterviewMutationOutcome {
  readonly request: InterviewRescheduleRequestSummary;
}

export interface InterviewCancellationOutcome {
  readonly auditEvents: readonly ApplicationAuditEvent[];
  readonly cancellations: readonly CancelledInterviewNotice[];
  readonly cancelledCount: number;
  readonly remindersCancelled: number;
}

const requestScalarFields = [
  "alternativeDurationMinutes",
  "alternativeStartsAt",
  "applicationId",
  "createdAt",
  "decidedAt",
  "decidedById",
  "decisionReason",
  "id",
  "interviewId",
  "proposedDurationMinutes",
  "proposedStartsAt",
  "reason",
  "requestedById",
  "requestedByRole",
  "slug",
  "status",
  "updatedAt",
] as const;

const roundScalarFields = [
  "applicationId",
  "attendanceNote",
  "attendanceOutcome",
  "attendanceRecordedAt",
  "attendanceRecordedById",
  "cancelKind",
  "cancelReason",
  "cancelledAt",
  "createdAt",
  "createdById",
  "durationMinutes",
  "id",
  "instructions",
  "location",
  "mode",
  "originalDurationMinutes",
  "originalStartsAt",
  "phoneContact",
  "roundNumber",
  "rsvpAt",
  "scheduleVersion",
  "slug",
  "startsAt",
  "title",
  "updatedAt",
  "videoLink",
] as const;

const roundFragment = (client: InterviewTransactionClient) =>
  client.orm.public.InterviewRound.fragment((round) =>
    round
      .select(...roundScalarFields)
      .include("rescheduleRequests", (request) =>
        request
          .select(...requestScalarFields)
          .orderBy([(x) => x.createdAt.asc(), (x) => x.id.asc()])
      )
  );

const roundWithApplicationFragment = (client: InterviewTransactionClient) =>
  client.orm.public.InterviewRound.fragment((round) =>
    round
      .with(roundFragment(client))
      .include("application", (application) =>
        application.with(applicationFactsFragment(client))
      )
  );

const requestFragment = (client: InterviewTransactionClient) =>
  client.orm.public.InterviewRescheduleRequest.fragment((request) =>
    request.select(...requestScalarFields)
  );

const requestWithInterviewFragment = (client: InterviewTransactionClient) =>
  client.orm.public.InterviewRescheduleRequest.fragment((request) =>
    request
      .select(...requestScalarFields)
      .include("interview", (interview) =>
        interview.with(roundWithApplicationFragment(client))
      )
  );

const trimmedOrNull = (value: string | null | undefined, max: number) => {
  const text = value?.trim() ?? "";

  return text.length === 0 ? null : text.slice(0, max);
};

const actorBigIntId = (actor: Actor) => toBigIntId(actor.userId);

const requireInterviewDuration: (
  value: number | null | undefined
) => InterviewResult<number> = (value) => {
  const duration = interviewDurationValue(value);

  return duration === null
    ? Result.fail(applicationValidationError("interview_duration_invalid"))
    : Result.succeed(duration);
};

const requireFutureInterviewTime: (
  value: Date,
  now: Date
) => InterviewResult<undefined> = (value, now) =>
  Number.isNaN(value.getTime()) || value.getTime() <= now.getTime()
    ? Result.fail(applicationValidationError("interview_time_invalid"))
    : Result.succeed(undefined);

const validateInterviewDetails = (input: {
  instructions?: string | null | undefined;
  location?: string | null | undefined;
  phoneContact?: string | null | undefined;
  title?: string | null | undefined;
  videoLink?: string | null | undefined;
}) => {
  if ((input.title?.trim().length ?? 0) > interviewTitleMaxLength) {
    return Result.fail(applicationValidationError("interview_title_too_long"));
  }

  if (
    (input.instructions?.trim().length ?? 0) > interviewInstructionsMaxLength
  ) {
    return Result.fail(
      applicationValidationError("interview_instructions_too_long")
    );
  }

  if ((input.location?.trim().length ?? 0) > interviewLocationMaxLength) {
    return Result.fail(
      applicationValidationError("interview_mode_detail_invalid")
    );
  }

  if (
    (input.phoneContact?.trim().length ?? 0) > interviewPhoneContactMaxLength
  ) {
    return Result.fail(
      applicationValidationError("interview_mode_detail_invalid")
    );
  }

  if ((input.videoLink?.trim().length ?? 0) > interviewVideoLinkMaxLength) {
    return Result.fail(
      applicationValidationError("interview_mode_detail_invalid")
    );
  }

  return Result.succeed(undefined);
};

const resolveRepresentativeCompany: (
  client: InterviewTransactionClient,
  actor: Actor
) => Promise<
  InterviewResult<{
    active: boolean;
    employerUserId: bigint | null;
    id: bigint;
    registeredName: string;
    slug: string;
  }>
> = async (client, actor) => {
  if (
    actor.role !== "company_representative" ||
    actor.scopeType !== "company" ||
    actor.scopeId === null ||
    actor.scopeId.length === 0
  ) {
    return Result.fail(applicationNotFoundError("application"));
  }

  const actorId = actorBigIntId(actor);

  if (actorId === null) {
    return Result.fail(applicationNotFoundError("application"));
  }

  const company = await client.orm.public.Company.select(
    "employerUserId",
    "id",
    "registeredName",
    "slug"
  )
    .where(slugOrIdWhere(actor.scopeId))
    .first();

  if (company === null) {
    return Result.fail(applicationNotFoundError("application"));
  }

  if (company.employerUserId === actorId) {
    return Result.succeed({ ...company, active: true });
  }

  const claim = await client.orm.public.EmployerClaim.select("id")
    .where({
      claimantId: actorId,
      companyId: company.id,
      status: "approved",
    })
    .first();

  if (claim !== null) {
    return Result.succeed({ ...company, active: true });
  }

  const representative = await client.orm.public.CompanyRepresentative.select(
    "id"
  )
    .where({
      companyId: company.id,
      status: "active",
      userId: actorId,
    })
    .first();

  return Result.succeed({ ...company, active: representative !== null });
};

const requireStudentActorId: (actor: Actor) => InterviewResult<bigint> = (
  actor
) => {
  if (actor.role !== "student") {
    return Result.fail(applicationNotFoundError("application"));
  }

  const studentId = actorBigIntId(actor);

  if (studentId === null) {
    return Result.fail(applicationNotFoundError("application"));
  }

  return Result.succeed(studentId);
};

const applicationFactsRowSchema = Schema.Struct({
  id: Schema.BigInt,
  posting: Schema.Struct({
    company: Schema.Struct({
      companyRepresentatives: Schema.Array(
        Schema.Struct({ email: Schema.String, userId: Schema.BigInt })
      ),
      employerUserId: nullableBigInt,
      id: Schema.BigInt,
      registeredName: Schema.String,
      slug: Schema.String,
      vacantAt: nullableDate,
    }),
    companyId: Schema.BigInt,
    id: Schema.BigInt,
    positionTitle: Schema.String,
    slug: Schema.String,
    takedownStatus: nullableString,
  }),
  slug: Schema.String,
  status: Schema.Literals([
    "submitted",
    "under_review",
    "shortlisted",
    "offered",
    "offer_accepted",
    "offer_declined",
    "rejected",
    "withdrawn",
    "closed",
    "expired",
  ]),
  student: Schema.Struct({
    email: Schema.String,
    id: Schema.BigInt,
    name: Schema.String,
    role: Schema.String,
  }),
  studentId: Schema.BigInt,
  termsSnapshot: Schema.Unknown,
});

const decodeApplicationFacts = (row: unknown) =>
  Schema.decodeUnknownResult(applicationFactsRowSchema)(row);

const applicationFactsFragment = (client: InterviewTransactionClient) =>
  client.orm.public.Application.fragment((application) =>
    application
      .select("id", "slug", "status", "studentId", "termsSnapshot")
      .include("posting", (posting) =>
        posting
          .select("companyId", "id", "positionTitle", "slug", "takedownStatus")
          .include("company", (company) =>
            company
              .select(
                "employerUserId",
                "id",
                "registeredName",
                "slug",
                "vacantAt"
              )
              .include("companyRepresentatives", (representative) =>
                representative
                  .select("email", "userId")
                  .where({ status: "active" })
                  .with((q) => q.where((x) => x.userId.isNotNull()))
              )
          )
      )
      .include("student", (student) =>
        student.select("email", "id", "name", "role")
      )
  );

interface ApplicationFactsRow {
  id: bigint;
  posting: {
    id: bigint;
    slug: string;
    positionTitle: string;
    companyId: bigint;
    takedownStatus: string | null;
    company: {
      id: bigint;
      slug: string;
      registeredName: string;
      employerUserId: bigint | null;
      vacantAt: Date | null;
      companyRepresentatives: readonly {
        email: string;
        userId: bigint | null;
      }[];
    };
  };
  slug: string;
  status: DbApplicationStatus;
  student: {
    email: string;
    id: bigint;
    name: string;
    role: string;
  };
  studentId: bigint;
  termsSnapshot: unknown;
}

const readApplicationFacts: (
  client: InterviewTransactionClient,
  ref: string
) => Promise<InterviewResult<ApplicationFactsRow>> = async (client, ref) => {
  const record = await client.orm.public.Application.with(
    applicationFactsFragment(client)
  )
    .where(slugOrIdWhere(ref))
    .first();

  if (record === null) {
    return Result.fail(applicationNotFoundError("application"));
  }

  return decodeApplicationFacts(record);
};

const factsFor = (record: ApplicationFactsRow) => {
  const termsTitle = termsTitleOf(record.termsSnapshot);

  return {
    companyId: record.posting.company.id,
    companyName: record.posting.company.registeredName,
    companySlug: record.posting.company.slug,
    id: record.id,
    postingId: record.posting.id,
    postingSlug: record.posting.slug,
    role: termsTitle ?? record.posting.positionTitle,
    status: record.status,
    studentEmail: record.student.email,
    studentId: record.studentId,
    studentName: record.student.name,
    termsTitle,
  };
};

const requireApplicationCompany: (
  client: InterviewTransactionClient,
  actor: Actor,
  applicationRef: string
) => Promise<
  InterviewResult<{
    company: {
      active: boolean;
      employerUserId: bigint | null;
      id: bigint;
      registeredName: string;
      slug: string;
    };
    facts: ReturnType<typeof factsFor>;
    record: ApplicationFactsRow;
  }>
> = async (client, actor, applicationRef) => {
  const companyResult = await resolveRepresentativeCompany(client, actor);

  if (Result.isFailure(companyResult)) {
    return Result.fail(companyResult.failure);
  }

  const company = companyResult.success;
  const recordResult = await readApplicationFacts(client, applicationRef);

  if (Result.isFailure(recordResult)) {
    return Result.fail(recordResult.failure);
  }

  const record = recordResult.success;

  if (record.posting.companyId !== company.id) {
    return Result.fail(applicationNotFoundError("application"));
  }

  if (!company.active) {
    const usable = recruitmentUsableCheck(record);

    if (Result.isFailure(usable)) {
      return Result.fail(usable.failure);
    }

    return Result.fail(applicationNotFoundError("application"));
  }

  return Result.succeed({ company, facts: factsFor(record), record });
};

const takedownActiveStatuses = ["taken_down", "pending_review", "returned"];

const postingTakedownActive = (status: string | null | undefined) =>
  takedownActiveStatuses.some((value) => value === status);

const recruitmentUsableCheck: (
  record: ApplicationFactsRow
) => InterviewResult<undefined> = (record) => {
  if (postingTakedownActive(record.posting.takedownStatus)) {
    return Result.fail(applicationConflictError("posting_taken_down"));
  }

  if (record.posting.company.vacantAt !== null) {
    return Result.fail(applicationConflictError("company_vacant"));
  }

  return Result.succeed(undefined);
};

const interviewableStatuses: ReadonlySet<DbApplicationStatus> = new Set([
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_declined",
  "expired",
]);

const interviewableStatusCheck: (
  status: DbApplicationStatus
) => InterviewResult<undefined> = (status) =>
  interviewableStatuses.has(status)
    ? Result.succeed(undefined)
    : Result.fail(
        applicationConflictError("application_interview_transition_invalid")
      );

const recipientsForRecord = async (
  client: InterviewTransactionClient,
  record: ApplicationFactsRow
) => {
  const representativeIds = new Set<bigint>();

  if (record.posting.company.employerUserId !== null) {
    representativeIds.add(record.posting.company.employerUserId);
  }

  for (const representative of record.posting.company.companyRepresentatives) {
    if (representative.userId !== null) {
      representativeIds.add(representative.userId);
    }
  }

  if (representativeIds.size === 0) {
    const emptyRecipients: ApplicationNoticeRecipient[] = [];

    return emptyRecipients;
  }

  const users = await client.orm.public.User.select("email", "id")
    .where((x) => x.id.in([...representativeIds]))
    .orderBy((x) => x.id.asc())
    .all();

  return users.map(
    (user) =>
      ({
        email: user.email,
        userId: String(user.id),
      }) satisfies ApplicationNoticeRecipient
  );
};

export const placementRecipients = async (
  client: InterviewTransactionClient,
  slugs: readonly string[]
) => {
  const rows = await client.orm.public.Application.with(
    applicationFactsFragment(client)
  )
    .where((x) => x.slug.in([...slugs]))
    .all();

  const targets = await Effect.runPromise(
    Effect.forEach(
      rows,
      (rowInput) =>
        Effect.promise(async () => {
          const row = decodeApplicationFacts(rowInput);

          if (Result.isFailure(row)) {
            return [];
          }

          const recipients = await recipientsForRecord(client, row.success);

          return recipients.map((recipient) => ({
            applicationId: row.success.slug,
            student: row.success.student.name,
            role: row.success.posting.positionTitle,
            recipient,
          }));
        }),
      { concurrency: "unbounded" }
    )
  );

  return targets.flat();
};

const noticeFactsFor = async (
  client: InterviewTransactionClient,
  input: {
    alternativeStartsAt?: Date | null | undefined;
    applicationSlug: string;
    companyName: string;
    originalScheduledAt?: Date | null | undefined;
    reason?: string | null | undefined;
    record: ApplicationFactsRow;
    role: string;
    scheduledAt: Date;
  }
) => {
  const representatives = await recipientsForRecord(client, input.record);

  return {
    alternativeStartsAt: input.alternativeStartsAt?.toISOString() ?? null,
    applicationId: input.applicationSlug,
    companyName: input.companyName,
    originalScheduledAt: input.originalScheduledAt?.toISOString() ?? null,
    reason: input.reason ?? null,
    representatives,
    role: input.role,
    scheduledAt: input.scheduledAt.toISOString(),
    student: {
      email: input.record.student.email,
      userId: String(input.record.student.id),
    },
  } satisfies InterviewNoticeFacts;
};

const decodeRound = (row: unknown) =>
  Schema.decodeUnknownResult(interviewRoundRowSchema)(row);

const hasApplication = (
  row: unknown
): row is { readonly application: unknown } =>
  Predicate.isObject(row) && "application" in row;

const decodeRoundWithApplication = (row: unknown) =>
  Result.all([
    decodeRound(row),
    decodeApplicationFacts(hasApplication(row) ? row.application : undefined),
  ]).pipe(Result.map(([record, application]) => ({ application, record })));

const loadRound: (
  client: InterviewTransactionClient,
  interviewId: string
) => Promise<
  InterviewResult<{
    application: ApplicationFactsRow;
    record: InterviewRoundRecord;
  }>
> = async (client, interviewId) => {
  const row = await client.orm.public.InterviewRound.with(
    roundWithApplicationFragment(client)
  )
    .where(slugOrIdWhere(interviewId))
    .first();

  if (row === null) {
    return Result.fail(applicationNotFoundError("interview"));
  }

  return decodeRoundWithApplication(row);
};

export const interviewSummaryOf = (
  record: InterviewRoundRecord,
  warnings?: InterviewRoundWarnings
) => {
  const overlapWarnings = warnings ?? {
    representativeConflict: false,
    studentConflict: false,
  };

  return {
    attendanceNote: record.attendanceNote,
    attendanceOutcome:
      record.attendanceOutcome === "completed" ||
      record.attendanceOutcome === "absent"
        ? record.attendanceOutcome
        : null,
    attendanceRecordedAt: record.attendanceRecordedAt?.toISOString() ?? null,
    cancelKind:
      record.cancelKind === "withdrawal" ||
      record.cancelKind === "rejection" ||
      record.cancelKind === "competing_closure" ||
      record.cancelKind === "takedown" ||
      record.cancelKind === "vacancy" ||
      record.cancelKind === "representative"
        ? record.cancelKind
        : null,
    cancelReason: record.cancelReason,
    cancelled: record.cancelledAt !== null,
    cancelledAt: record.cancelledAt?.toISOString() ?? null,
    confirmed: record.rsvpAt !== null,
    confirmedAt: record.rsvpAt?.toISOString() ?? null,
    durationMinutes: record.durationMinutes,
    id: String(record.id),
    instructions: record.instructions,
    location: record.location,
    mode: record.mode,
    notes: record.instructions,
    originalDurationMinutes: record.originalDurationMinutes,
    originalStartsAt: record.originalStartsAt.toISOString(),
    overlapWarnings,
    pendingReschedule: record.rescheduleRequests.some((request) =>
      interviewRescheduleOpen(request.status)
    ),
    phoneContact: record.phoneContact,
    rescheduleRequests: record.rescheduleRequests.map(
      (request) =>
        ({
          alternativeDurationMinutes: request.alternativeDurationMinutes,
          alternativeStartsAt:
            request.alternativeStartsAt?.toISOString() ?? null,
          decidedAt: request.decidedAt?.toISOString() ?? null,
          decisionReason: request.decisionReason,
          id: request.slug,
          proposedDurationMinutes: request.proposedDurationMinutes,
          proposedStartsAt: request.proposedStartsAt?.toISOString() ?? null,
          reason: request.reason,
          requestedAt: request.createdAt.toISOString(),
          requestedByRole: request.requestedByRole,
          status: request.status,
        }) satisfies InterviewRescheduleRequestSummary
    ),
    roundNumber: record.roundNumber,
    rsvpAt: record.rsvpAt?.toISOString() ?? null,
    scheduleVersion: record.scheduleVersion,
    scheduledAt: record.startsAt.toISOString(),
    title: record.title,
    videoLink: record.videoLink,
  };
};

export const loadInterviewRecordsForApplications = async (
  client: InterviewTransactionClient,
  applicationIds: readonly bigint[]
) => {
  if (applicationIds.length === 0) {
    return Result.succeed(new Map<string, InterviewRoundRecord[]>());
  }

  const rows = await client.orm.public.InterviewRound.with(
    roundFragment(client)
  )
    .where((x) => x.applicationId.in([...applicationIds]))
    .orderBy([
      (x) => x.startsAt.asc(),
      (x) => x.roundNumber.asc(),
      (x) => x.id.asc(),
    ])
    .all();

  const decoded = Result.all(rows.map((row) => decodeRound(row)));

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const grouped = new Map<string, InterviewRoundRecord[]>();

  for (const record of decoded.success) {
    const key = String(record.applicationId);
    const list = grouped.get(key) ?? [];
    list.push(record);
    grouped.set(key, list);
  }

  return Result.succeed(grouped);
};

export const loadInterviewRecordsForApplication = async (
  client: InterviewTransactionClient,
  applicationId: bigint
) => {
  const decoded = await loadInterviewRecordsForApplications(client, [
    applicationId,
  ]);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed(decoded.success.get(String(applicationId)) ?? []);
};

export interface InterviewOverlapSubject {
  readonly companyId: bigint;
  readonly durationMinutes: number;
  readonly roundId: bigint;
  readonly startsAt: Date;
  readonly studentId: bigint;
}

const noOverlapWarnings = () => ({
  representativeConflict: false,
  studentConflict: false,
});

interface OverlapCandidate {
  readonly application?: {
    readonly posting?: { readonly companyId: bigint } | null;
    readonly studentId: bigint;
  } | null;
  readonly durationMinutes: number;
  readonly id: bigint;
  readonly startsAt: Date;
}

const overlapScanWindowFor = (inputs: readonly InterviewOverlapSubject[]) => {
  let startMs = Number.POSITIVE_INFINITY;
  let endMs = Number.NEGATIVE_INFINITY;

  for (const input of inputs) {
    startMs = Math.min(startMs, input.startsAt.getTime() - 480 * 60_000);
    endMs = Math.max(
      endMs,
      input.startsAt.getTime() + input.durationMinutes * 60_000
    );
  }

  return { endMs, startMs };
};

const firstCandidateIndexAtOrAfter = (
  candidates: readonly OverlapCandidate[],
  startMs: number
) => {
  let low = 0;
  let high = candidates.length;

  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const candidate = candidates[middle];

    if (candidate !== undefined && candidate.startsAt.getTime() < startMs) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  return low;
};

const overlapMatchFor = (
  subject: InterviewOverlapSubject,
  candidate: OverlapCandidate
) => {
  if (candidate.id === subject.roundId) {
    return null;
  }

  const companyMatched =
    candidate.application?.posting?.companyId === subject.companyId;

  const studentMatched = candidate.application?.studentId === subject.studentId;

  if (!companyMatched && !studentMatched) {
    return null;
  }

  const overlaps = intervalsOverlap({
    leftDurationMinutes: subject.durationMinutes,
    leftStartsAt: subject.startsAt,
    rightDurationMinutes: candidate.durationMinutes,
    rightStartsAt: candidate.startsAt,
  });

  return overlaps ? { companyMatched, studentMatched } : null;
};

const overlapWarningsForSubject = (
  subject: InterviewOverlapSubject,
  sortedCandidates: readonly OverlapCandidate[]
) => {
  const windowStart = subject.startsAt.getTime() - 480 * 60_000;

  const windowEnd =
    subject.startsAt.getTime() + subject.durationMinutes * 60_000;

  const startIndex = firstCandidateIndexAtOrAfter(
    sortedCandidates,
    windowStart
  );

  let representativeConflict = false;
  let studentConflict = false;

  for (let index = startIndex; index < sortedCandidates.length; index += 1) {
    const candidate = sortedCandidates[index];

    if (candidate === undefined || candidate.startsAt.getTime() >= windowEnd) {
      break;
    }

    const match = overlapMatchFor(subject, candidate);

    if (match === null) {
      continue;
    }

    if (match.companyMatched) {
      representativeConflict = true;
    }

    if (match.studentMatched) {
      studentConflict = true;
    }

    if (representativeConflict && studentConflict) {
      break;
    }
  }

  return { representativeConflict, studentConflict };
};

export const overlapWarningsForRounds = async (
  client: InterviewTransactionClient,
  inputs: readonly InterviewOverlapSubject[]
) => {
  const warnings = new Map<string, InterviewRoundWarnings>();

  if (inputs.length === 0) {
    return warnings;
  }

  const companyIds = [...new Set(inputs.map((input) => input.companyId))];
  const studentIds = [...new Set(inputs.map((input) => input.studentId))];
  const { endMs, startMs } = overlapScanWindowFor(inputs);

  const candidates = await client.orm.public.InterviewRound.select(
    "durationMinutes",
    "id",
    "startsAt"
  )
    .include("application", (application) =>
      application
        .select("studentId")
        .include("posting", (posting) => posting.select("companyId"))
    )
    .where({ cancelledAt: null })
    .where((x) =>
      and(x.startsAt.gte(new Date(startMs)), x.startsAt.lt(new Date(endMs)))
    )
    .where((x) =>
      x.application.some((application) =>
        or(
          application.posting.some((posting) =>
            posting.companyId.in(companyIds)
          ),
          application.studentId.in(studentIds)
        )
      )
    )
    .orderBy((x) => x.id.asc())
    .all();

  const sortedCandidates = candidates.toSorted(
    (left, right) => left.startsAt.getTime() - right.startsAt.getTime()
  );

  for (const input of inputs) {
    warnings.set(
      String(input.roundId),
      overlapWarningsForSubject(input, sortedCandidates)
    );
  }

  return warnings;
};

export const overlapWarningsForRound = async (
  client: InterviewTransactionClient,
  input: InterviewOverlapSubject
) => {
  const warnings = await overlapWarningsForRounds(client, [input]);

  return warnings.get(String(input.roundId)) ?? noOverlapWarnings();
};

export const interviewSummariesWithWarnings = (
  records: readonly InterviewRoundRecord[],
  warningsByRoundId: ReadonlyMap<string, InterviewRoundWarnings>
) =>
  records.map((record) =>
    interviewSummaryOf(
      record,
      record.cancelledAt === null
        ? (warningsByRoundId.get(String(record.id)) ?? noOverlapWarnings())
        : noOverlapWarnings()
    )
  );

export const summariesWithWarnings = async (
  client: InterviewTransactionClient,
  input: {
    application: {
      id: bigint;
      posting: { companyId: bigint };
      studentId: bigint;
    };
    records: readonly InterviewRoundRecord[];
  }
) => {
  const warnings = await overlapWarningsForRounds(
    client,
    input.records
      .filter((record) => record.cancelledAt === null)
      .map((record) => ({
        companyId: input.application.posting.companyId,
        durationMinutes: record.durationMinutes,
        roundId: record.id,
        startsAt: record.startsAt,
        studentId: input.application.studentId,
      }))
  );

  return interviewSummariesWithWarnings(input.records, warnings);
};

export const primaryInterviewSummaryFor = (
  records: readonly InterviewRoundRecord[],
  now: Date
) => {
  const active = records.filter((record) => record.cancelledAt === null);

  const upcoming = active
    .filter((record) => record.startsAt.getTime() >= now.getTime())
    .toSorted(
      (left, right) =>
        left.startsAt.getTime() - right.startsAt.getTime() ||
        left.roundNumber - right.roundNumber
    );

  if (upcoming[0] !== undefined) {
    return upcoming[0];
  }

  const [latestActive] = active.toSorted(
    (left, right) =>
      right.startsAt.getTime() - left.startsAt.getTime() ||
      right.roundNumber - left.roundNumber
  );

  if (latestActive !== undefined) {
    return latestActive;
  }

  return (
    records.toSorted(
      (left, right) =>
        right.startsAt.getTime() - left.startsAt.getTime() ||
        right.roundNumber - left.roundNumber
    )[0] ?? null
  );
};

const reminderPrefixFor = (applicationSlug: string, roundSlug: string) =>
  `interview-reminder:${applicationSlug}:${roundSlug}:`;

const deleteReminderJobsForRound = async (
  client: InterviewTransactionClient,
  applicationSlug: string,
  roundSlug: string
) =>
  await client.orm.public.Job.where((x) =>
    x.idempotencyKey.like(`${reminderPrefixFor(applicationSlug, roundSlug)}%`)
  )
    .where((x) => x.status.in(["pending", "retry"]))
    .where({ subjectType: "application" })
    .deleteAndCount();

const reminderKeyFor = (input: {
  applicationSlug: string;
  leadMinutes: number;
  recipientRole: "company_representative" | "student";
  roundSlug: string;
  scheduleVersion: number;
  userId: string;
}) => {
  const suffix = createHash("sha1")
    .update(
      `${input.roundSlug}:${input.scheduleVersion}:${input.leadMinutes}:${input.recipientRole}:${input.userId}`
    )
    .digest("hex")
    .slice(0, 20);

  return `interview-reminder:${input.applicationSlug}:${input.roundSlug}:${input.leadMinutes}:${input.recipientRole}:${suffix}`;
};

const scheduleRoundReminders = async (
  client: InterviewTransactionClient,
  input: {
    application: ApplicationFactsRow;
    record: InterviewRoundRecord;
    now: Date;
  }
) => {
  await deleteReminderJobsForRound(
    client,
    input.application.slug,
    input.record.slug
  );

  if (input.record.cancelledAt !== null) {
    return 0;
  }

  const leadTimes = reminderLeadTimesFor({
    now: input.now,
    startsAt: input.record.startsAt,
  });

  if (leadTimes.length === 0) {
    return 0;
  }

  const representatives = await recipientsForRecord(client, input.application);

  const student = {
    email: input.application.student.email,
    role: "student" as const,
    userId: String(input.application.student.id),
  };

  const recipients = [
    student,
    ...representatives.map((recipient) => ({
      email: recipient.email,
      role: "company_representative" as const,
      userId: recipient.userId,
    })),
  ];

  const jobs: CreateInput<Contract, "Job">[] = [];

  for (const lead of leadTimes) {
    for (const recipient of recipients) {
      const template =
        recipient.role === "student"
          ? "student_interview_reminder"
          : "representative_interview_reminder";

      const variables = {
        company: input.application.posting.company.registeredName,
        role: input.application.posting.positionTitle,
        scheduledAt: input.record.startsAt.toISOString(),
      };

      const idempotencyKey = reminderKeyFor({
        applicationSlug: input.application.slug,
        leadMinutes: lead.leadMinutes,
        recipientRole: recipient.role,
        roundSlug: input.record.slug,
        scheduleVersion: input.record.scheduleVersion,
        userId: recipient.userId,
      });

      jobs.push({
        idempotencyKey,
        jobType: "email_notification",
        nextAttemptAt: lead.reminderAt,
        payload: {
          recipientUserId: recipient.userId,
          roundSlug: input.record.slug,
          scheduleVersion: input.record.scheduleVersion,
          template,
          variables,
        },
        status: "pending",
        subjectId: input.application.id,
        subjectSlug: input.application.slug,
        subjectType: "application",
      });
    }
  }

  const created = await client.orm.public.Job.createAndCount(jobs, {
    onConflict: "skip",
  });

  return created;
};

const auditEventOf = (input: {
  action: string;
  actor: Actor;
  metadata: AuditMetadata;
  reason?: string | null | undefined;
  targetId: string;
}) =>
  ({
    action: input.action,
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: input.metadata,
    outcome: "done",
    reason: input.reason ?? null,
    targetId: input.targetId,
    targetType: "application",
  }) satisfies ApplicationAuditEvent;

export const scheduleInterviewRoundWithClient = async (
  client: InterviewTransactionClient,
  input: {
    actor: Actor;
    applicationId: string;
    durationMinutes?: number | null | undefined;
    instructions?: string | null | undefined;
    location?: string | null | undefined;
    mode: InterviewMode;
    now: Date;
    phoneContact?: string | null | undefined;
    startsAt: Date;
    title?: string | null | undefined;
    videoLink?: string | null | undefined;
  }
) => {
  if (!interviewModes.some((mode) => mode === input.mode)) {
    return Result.fail(
      applicationValidationError("interview_mode_detail_invalid")
    );
  }

  const detailCheck = validateInterviewDetails(input);

  if (Result.isFailure(detailCheck)) {
    return Result.fail(detailCheck.failure);
  }

  const timeCheck = requireFutureInterviewTime(input.startsAt, input.now);

  if (Result.isFailure(timeCheck)) {
    return Result.fail(timeCheck.failure);
  }

  const durationResult = requireInterviewDuration(input.durationMinutes);

  if (Result.isFailure(durationResult)) {
    return Result.fail(durationResult.failure);
  }

  const durationMinutes = durationResult.success;

  const companyResult = await requireApplicationCompany(
    client,
    input.actor,
    input.applicationId
  );

  if (Result.isFailure(companyResult)) {
    return Result.fail(companyResult.failure);
  }

  const { facts, record } = companyResult.success;

  const usable = recruitmentUsableCheck(record);

  if (Result.isFailure(usable)) {
    return Result.fail(usable.failure);
  }

  const statusCheck = interviewableStatusCheck(record.status);

  if (Result.isFailure(statusCheck)) {
    return Result.fail(statusCheck.failure);
  }

  const actorId = actorBigIntId(input.actor);

  const maximum = await client.orm.public.InterviewRound.where({
    applicationId: record.id,
  }).aggregate((a) => ({ max: a.max("roundNumber") }));

  const roundNumber = (maximum.max ?? 0) + 1;

  await client.orm.public.InterviewRound.create({
    applicationId: record.id,
    createdById: actorId,
    durationMinutes,
    instructions: trimmedOrNull(
      input.instructions,
      interviewInstructionsMaxLength
    ),
    location: trimmedOrNull(input.location, interviewLocationMaxLength),
    mode: input.mode,
    originalDurationMinutes: durationMinutes,
    originalStartsAt: input.startsAt,
    phoneContact: trimmedOrNull(
      input.phoneContact,
      interviewPhoneContactMaxLength
    ),
    roundNumber,
    scheduleVersion: 1,
    slug: randomUUID(),
    startsAt: input.startsAt,
    title: trimmedOrNull(input.title, interviewTitleMaxLength),
    videoLink: trimmedOrNull(input.videoLink, interviewVideoLinkMaxLength),
  });

  const created = await client.orm.public.InterviewRound.with(
    roundFragment(client)
  )
    .where({ applicationId: record.id, roundNumber })
    .firstOrThrow();

  const decodedCreated = decodeRound(created);

  if (Result.isFailure(decodedCreated)) {
    return Result.fail(decodedCreated.failure);
  }

  const round = decodedCreated.success;

  const warnings = await overlapWarningsForRound(client, {
    companyId: record.posting.company.id,
    durationMinutes: round.durationMinutes,
    roundId: round.id,
    startsAt: round.startsAt,
    studentId: record.studentId,
  });

  await scheduleRoundReminders(client, {
    application: record,
    now: input.now,
    record: round,
  });

  const notice = await noticeFactsFor(client, {
    applicationSlug: record.slug,
    companyName: facts.companyName,
    record,
    role: facts.role,
    scheduledAt: round.startsAt,
  });

  return Result.succeed({
    applicationId: record.slug,
    auditEvents: [
      auditEventOf({
        action: "application.interview",
        actor: input.actor,
        metadata: {
          applicationId: record.slug,
          durationMinutes: round.durationMinutes,
          instructions: round.instructions,
          location: round.location,
          mode: round.mode,
          notes: round.instructions,
          originalStartsAt: round.originalStartsAt.toISOString(),
          phoneContact: round.phoneContact,
          roundId: String(round.id),
          roundNumber: round.roundNumber,
          scheduledAt: round.startsAt.toISOString(),
          title: round.title,
          videoLink: round.videoLink,
        },
        targetId: record.slug,
      }),
    ],
    interview: interviewSummaryOf(round, warnings),
    notice,
  } satisfies InterviewMutationOutcome);
};

const loadOwnedRepresentativeRound: (
  client: InterviewTransactionClient,
  input: { actor: Actor; interviewId: string }
) => Promise<
  InterviewResult<{
    application: ApplicationFactsRow;
    company: { id: bigint; registeredName: string; slug: string };
    record: InterviewRoundRecord;
  }>
> = async (client, input) => {
  const companyResult = await resolveRepresentativeCompany(client, input.actor);

  if (Result.isFailure(companyResult)) {
    return Result.fail(companyResult.failure);
  }

  const company = companyResult.success;
  const loaded = await loadRound(client, input.interviewId);

  if (Result.isFailure(loaded)) {
    return Result.fail(loaded.failure);
  }

  const { application, record } = loaded.success;

  if (application.posting.companyId !== company.id) {
    return Result.fail(applicationNotFoundError("interview"));
  }

  if (!company.active) {
    const usable = recruitmentUsableCheck(application);

    if (Result.isFailure(usable)) {
      return Result.fail(usable.failure);
    }

    return Result.fail(applicationNotFoundError("interview"));
  }

  return Result.succeed({
    application,
    company: {
      id: company.id,
      registeredName: company.registeredName,
      slug: company.slug,
    },
    record,
  });
};

const closeOpenRequests = async (
  client: InterviewTransactionClient,
  input: {
    decidedById: bigint | null;
    decisionReason: string;
    interviewIds: readonly bigint[];
    now: Date;
    status: InterviewRescheduleStatus;
  }
) => {
  if (input.interviewIds.length === 0) {
    return 0;
  }

  return await client.orm.public.InterviewRescheduleRequest.where((x) =>
    x.interviewId.in([...input.interviewIds])
  )
    .where((x) => x.status.in(["pending", "alternative_proposed"]))
    .updateAndCount({
      decidedAt: input.now,
      decidedById: input.decidedById,
      decisionReason: input.decisionReason,
      status: input.status,
    });
};

interface InterviewRoundChangeInput {
  actor: Actor;
  durationMinutes?: number | null | undefined;
  instructions?: string | null | undefined;
  interviewId: string;
  location?: string | null | undefined;
  mode?: InterviewMode | undefined;
  now: Date;
  phoneContact?: string | null | undefined;
  reason: string;
  startsAt?: Date | undefined;
  title?: string | null | undefined;
  videoLink?: string | null | undefined;
}

const validateInterviewChange: (
  input: InterviewRoundChangeInput
) => InterviewResult<string> = (input) => {
  const reason = input.reason.trim();

  if (reason.length < reasonMinLength) {
    return Result.fail(applicationValidationError("reason_too_short"));
  }

  const detailCheck = validateInterviewDetails(input);

  if (Result.isFailure(detailCheck)) {
    return Result.fail(detailCheck.failure);
  }

  if (
    input.mode !== undefined &&
    !interviewModes.some((mode) => mode === input.mode)
  ) {
    return Result.fail(
      applicationValidationError("interview_mode_detail_invalid")
    );
  }

  return Result.succeed(reason);
};

const nextInterviewDurationFor: (
  record: InterviewRoundRecord,
  requestedDuration: number | null | undefined
) => InterviewResult<number> = (record, requestedDuration) => {
  if (requestedDuration === undefined || requestedDuration === null) {
    return Result.succeed(record.durationMinutes);
  }

  return requireInterviewDuration(requestedDuration);
};

const interviewRoundChangeData = (
  input: InterviewRoundChangeInput,
  record: InterviewRoundRecord,
  values: { durationMinutes: number; now: Date; startsAt: Date }
) => ({
  durationMinutes: values.durationMinutes,
  instructions:
    input.instructions === undefined
      ? record.instructions
      : trimmedOrNull(input.instructions, interviewInstructionsMaxLength),
  location:
    input.location === undefined
      ? record.location
      : trimmedOrNull(input.location, interviewLocationMaxLength),
  mode: input.mode ?? record.mode,
  phoneContact:
    input.phoneContact === undefined
      ? record.phoneContact
      : trimmedOrNull(input.phoneContact, interviewPhoneContactMaxLength),
  rsvpAt: null,
  scheduleVersion: record.scheduleVersion + 1,
  startsAt: values.startsAt,
  title:
    input.title === undefined
      ? record.title
      : trimmedOrNull(input.title, interviewTitleMaxLength),
  updatedAt: values.now,
  videoLink:
    input.videoLink === undefined
      ? record.videoLink
      : trimmedOrNull(input.videoLink, interviewVideoLinkMaxLength),
});

export const changeInterviewRoundWithClient = async (
  client: InterviewTransactionClient,
  input: InterviewRoundChangeInput
) => {
  const changeValidation = validateInterviewChange(input);

  if (Result.isFailure(changeValidation)) {
    return Result.fail(changeValidation.failure);
  }

  const reason = changeValidation.success;
  const loaded = await loadOwnedRepresentativeRound(client, input);

  if (Result.isFailure(loaded)) {
    return Result.fail(loaded.failure);
  }

  const { application, record } = loaded.success;
  const usable = recruitmentUsableCheck(application);

  if (Result.isFailure(usable)) {
    return Result.fail(usable.failure);
  }

  const statusCheck = interviewableStatusCheck(application.status);

  if (Result.isFailure(statusCheck)) {
    return Result.fail(statusCheck.failure);
  }

  if (record.cancelledAt !== null) {
    return Result.fail(applicationConflictError("interview_cancelled"));
  }

  const nextStartsAt = input.startsAt ?? record.startsAt;
  const timeCheck = requireFutureInterviewTime(nextStartsAt, input.now);

  if (Result.isFailure(timeCheck)) {
    return Result.fail(timeCheck.failure);
  }

  const durationResult = nextInterviewDurationFor(
    record,
    input.durationMinutes
  );

  if (Result.isFailure(durationResult)) {
    return Result.fail(durationResult.failure);
  }

  const nextDuration = durationResult.success;
  const { now } = input;
  const actorId = actorBigIntId(input.actor);

  await closeOpenRequests(client, {
    decidedById: actorId,
    decisionReason: "The representative changed the interview time directly.",
    interviewIds: [record.id],
    now,
    status: "withdrawn",
  });

  await client.orm.public.InterviewRound.where({ id: record.id }).updateFirst(
    interviewRoundChangeData(input, record, {
      durationMinutes: nextDuration,
      now,
      startsAt: nextStartsAt,
    })
  );

  const refreshed = await client.orm.public.InterviewRound.with(
    roundFragment(client)
  )
    .where({ id: record.id })
    .firstOrThrow();

  const decodedRefreshed = decodeRound(refreshed);

  if (Result.isFailure(decodedRefreshed)) {
    return Result.fail(decodedRefreshed.failure);
  }

  const round = decodedRefreshed.success;
  const facts = factsFor(application);

  const warnings = await overlapWarningsForRound(client, {
    companyId: application.posting.company.id,
    durationMinutes: round.durationMinutes,
    roundId: round.id,
    startsAt: round.startsAt,
    studentId: application.studentId,
  });

  await scheduleRoundReminders(client, {
    application,
    now,
    record: round,
  });

  const notice = await noticeFactsFor(client, {
    applicationSlug: application.slug,
    companyName: facts.companyName,
    originalScheduledAt: record.startsAt,
    reason: reason.slice(0, reasonMaxLength),
    record: application,
    role: facts.role,
    scheduledAt: round.startsAt,
  });

  return Result.succeed({
    previousInterview: {
      title: record.title,
      durationMinutes: record.durationMinutes,
      scheduledAt: record.startsAt.toISOString(),
    },
    applicationId: application.slug,
    auditEvents: [
      auditEventOf({
        action: "application.interview_change",
        actor: input.actor,
        metadata: {
          applicationId: application.slug,
          durationMinutes: round.durationMinutes,
          previousDurationMinutes: record.durationMinutes,
          previousScheduledAt: record.startsAt.toISOString(),
          reason,
          roundId: String(round.id),
          roundNumber: round.roundNumber,
          scheduledAt: round.startsAt.toISOString(),
          scheduleVersion: round.scheduleVersion,
        },
        reason,
        targetId: application.slug,
      }),
    ],
    interview: interviewSummaryOf(round, warnings),
    notice,
  } satisfies InterviewMutationOutcome);
};

export const cancelInterviewRoundWithClient = async (
  client: InterviewTransactionClient,
  input: {
    actor: Actor;
    interviewId: string;
    now: Date;
    reason: string;
  }
) => {
  const reason = input.reason.trim();

  if (reason.length < reasonMinLength) {
    return Result.fail(applicationValidationError("reason_too_short"));
  }

  const loaded = await loadOwnedRepresentativeRound(client, input);

  if (Result.isFailure(loaded)) {
    return Result.fail(loaded.failure);
  }

  const { application, record } = loaded.success;

  if (record.cancelledAt !== null) {
    return Result.fail(applicationConflictError("interview_cancelled"));
  }

  const { now } = input;

  await client.orm.public.InterviewRound.where({ id: record.id }).updateFirst({
    cancelKind: "representative",
    cancelReason: reason.slice(0, reasonMaxLength),
    cancelledAt: now,
    updatedAt: now,
  });
  await closeOpenRequests(client, {
    decidedById: actorBigIntId(input.actor),
    decisionReason: reason.slice(0, reasonMaxLength),
    interviewIds: [record.id],
    now,
    status: "cancelled",
  });
  await deleteReminderJobsForRound(client, application.slug, record.slug);

  const refreshed = await client.orm.public.InterviewRound.with(
    roundFragment(client)
  )
    .where({ id: record.id })
    .firstOrThrow();

  const decoded = decodeRound(refreshed);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const round = decoded.success;
  const facts = factsFor(application);

  const notice = await noticeFactsFor(client, {
    applicationSlug: application.slug,
    companyName: facts.companyName,
    reason: reason.slice(0, reasonMaxLength),
    record: application,
    role: facts.role,
    scheduledAt: record.startsAt,
  });

  return Result.succeed({
    applicationId: application.slug,
    auditEvents: [
      auditEventOf({
        action: "application.interview_cancel",
        actor: input.actor,
        metadata: {
          applicationId: application.slug,
          cancelKind: "representative",
          cancelledAt: now.toISOString(),
          mode: record.mode,
          roundId: String(record.id),
          roundNumber: record.roundNumber,
          scheduledAt: record.startsAt.toISOString(),
        },
        reason: reason.slice(0, reasonMaxLength),
        targetId: application.slug,
      }),
    ],
    interview: interviewSummaryOf(round),
    notice,
  } satisfies InterviewMutationOutcome);
};

const loadStudentApplicationForInterview: (
  client: InterviewTransactionClient,
  input: { actor: Actor; applicationId: string }
) => Promise<InterviewResult<ApplicationFactsRow>> = async (client, input) => {
  const studentResult = requireStudentActorId(input.actor);

  if (Result.isFailure(studentResult)) {
    return Result.fail(studentResult.failure);
  }

  const recordResult = await readApplicationFacts(client, input.applicationId);

  if (Result.isFailure(recordResult)) {
    return Result.fail(recordResult.failure);
  }

  const record = recordResult.success;

  if (record.studentId !== studentResult.success) {
    return Result.fail(applicationNotFoundError("application"));
  }

  return Result.succeed(record);
};

const studentInterviewableStatusCheck: (
  status: DbApplicationStatus
) => InterviewResult<undefined> = (status) =>
  status === "offer_accepted" ||
  status === "rejected" ||
  status === "withdrawn" ||
  status === "closed"
    ? Result.fail(applicationConflictError("application_not_active"))
    : Result.succeed(undefined);

const findStudentRound: (
  client: InterviewTransactionClient,
  input: {
    applicationId: bigint;
    interviewId?: string | null | undefined;
    now: Date;
  }
) => Promise<InterviewResult<InterviewRoundRecord>> = async (client, input) => {
  if (
    input.interviewId !== undefined &&
    input.interviewId !== null &&
    input.interviewId.length > 0
  ) {
    const row = await client.orm.public.InterviewRound.with(
      roundFragment(client)
    )
      .where(slugOrIdWhere(input.interviewId))
      .where({ applicationId: input.applicationId })
      .first();

    if (row === null) {
      return Result.fail(applicationNotFoundError("interview"));
    }

    const decoded = decodeRound(row);

    if (Result.isFailure(decoded)) {
      return Result.fail(decoded.failure);
    }

    return Result.succeed(decoded.success);
  }

  const rows = await client.orm.public.InterviewRound.with(
    roundFragment(client)
  )
    .where({ applicationId: input.applicationId, cancelledAt: null })
    .where((x) => x.startsAt.gte(input.now))
    .orderBy([(x) => x.startsAt.asc(), (x) => x.roundNumber.asc()])
    .all();

  const decodedRows = Result.all(rows.map((row) => decodeRound(row)));

  if (Result.isFailure(decodedRows)) {
    return Result.fail(decodedRows.failure);
  }

  const [upcoming] = decodedRows.success;

  if (upcoming !== undefined) {
    return Result.succeed(upcoming);
  }

  const latest = await client.orm.public.InterviewRound.with(
    roundFragment(client)
  )
    .where({ applicationId: input.applicationId })
    .orderBy([(x) => x.startsAt.desc(), (x) => x.roundNumber.desc()])
    .first();

  if (latest === null) {
    return Result.fail(applicationConflictError("interview_not_scheduled"));
  }

  const decodedLatest = decodeRound(latest);

  if (Result.isFailure(decodedLatest)) {
    return decodedLatest;
  }

  if (decodedLatest.success.cancelledAt !== null) {
    return Result.fail(applicationConflictError("interview_cancelled"));
  }

  return Result.succeed(decodedLatest.success);
};

export const confirmStudentInterviewRoundWithClient = async (
  client: InterviewTransactionClient,
  input: {
    actor: Actor;
    applicationId: string;
    interviewId?: string | null | undefined;
    now: Date;
  }
) => {
  const recordResult = await loadStudentApplicationForInterview(client, input);

  if (Result.isFailure(recordResult)) {
    return Result.fail(recordResult.failure);
  }

  const record = recordResult.success;
  const statusCheck = studentInterviewableStatusCheck(record.status);

  if (Result.isFailure(statusCheck)) {
    return Result.fail(statusCheck.failure);
  }

  const roundResult = await findStudentRound(client, {
    applicationId: record.id,
    interviewId: input.interviewId,
    now: input.now,
  });

  if (Result.isFailure(roundResult)) {
    return Result.fail(roundResult.failure);
  }

  const round = roundResult.success;

  if (round.cancelledAt !== null) {
    return Result.fail(applicationConflictError("interview_cancelled"));
  }

  if (round.rsvpAt !== null) {
    const emptyAudits: ApplicationAuditEvent[] = [];

    const unchanged: Result.Result<
      {
        auditEvents: readonly ApplicationAuditEvent[];
        interview: InterviewRoundSummary;
      },
      RowDecodeError
    > = Result.succeed({
      auditEvents: emptyAudits,
      interview: interviewSummaryOf(round),
    });

    return unchanged;
  }

  await client.orm.public.InterviewRound.where({ id: round.id }).updateFirst({
    rsvpAt: input.now,
    updatedAt: input.now,
  });

  const refreshed = await client.orm.public.InterviewRound.with(
    roundFragment(client)
  )
    .where({ id: round.id })
    .firstOrThrow();

  const decoded = decodeRound(refreshed);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const confirmed: Result.Result<
    {
      auditEvents: readonly ApplicationAuditEvent[];
      interview: InterviewRoundSummary;
    },
    RowDecodeError
  > = Result.succeed({
    auditEvents: [
      auditEventOf({
        action: "application.interview_confirm",
        actor: input.actor,
        metadata: {
          applicationId: record.slug,
          mode: round.mode,
          roundId: String(round.id),
          roundNumber: round.roundNumber,
          scheduledAt: round.startsAt.toISOString(),
          scheduleVersion: round.scheduleVersion,
        },
        targetId: record.slug,
      }),
    ],
    interview: interviewSummaryOf(decoded.success),
  });

  return confirmed;
};

const requestSummaryOf = (input: {
  decidedAt?: Date | null;
  decisionReason?: string | null;
  overrideDuration?: number | null;
  overrideStartsAt?: Date | null;
  request: InterviewRescheduleRequestRecord;
  status: InterviewRescheduleStatus;
}) => {
  const proposedStartsAt =
    input.request.proposedStartsAt ?? input.overrideStartsAt ?? null;

  const proposedDuration =
    input.request.proposedDurationMinutes ?? input.overrideDuration ?? null;

  return {
    alternativeDurationMinutes: input.request.alternativeDurationMinutes,
    alternativeStartsAt:
      input.request.alternativeStartsAt?.toISOString() ?? null,
    decidedAt: input.decidedAt?.toISOString() ?? null,
    decisionReason:
      input.decisionReason === undefined
        ? input.request.decisionReason
        : input.decisionReason,
    id: input.request.slug,
    proposedDurationMinutes: proposedDuration,
    proposedStartsAt: proposedStartsAt?.toISOString() ?? null,
    reason: input.request.reason,
    requestedAt: input.request.createdAt.toISOString(),
    requestedByRole: input.request.requestedByRole,
    status: input.status,
  } satisfies InterviewRescheduleRequestSummary;
};

const normalizedRescheduleRequestFor = (input: {
  now: Date;
  proposedDurationMinutes?: number | null | undefined;
  proposedStartsAt?: Date | null | undefined;
  reason: string;
}) => {
  const reason = input.reason.trim();

  if (reason.length < reasonMinLength) {
    return Result.fail(applicationValidationError("reason_too_short"));
  }

  if (reason.length > reasonMaxLength) {
    return Result.fail(applicationValidationError("reason_too_long"));
  }

  const proposedDuration =
    input.proposedDurationMinutes === undefined ||
    input.proposedDurationMinutes === null
      ? null
      : requestedInterviewDuration(input.proposedDurationMinutes);

  if (
    input.proposedDurationMinutes !== undefined &&
    input.proposedDurationMinutes !== null &&
    proposedDuration === null
  ) {
    return Result.fail(
      applicationValidationError("interview_duration_invalid")
    );
  }

  if (input.proposedStartsAt !== undefined && input.proposedStartsAt !== null) {
    const timeCheck = requireFutureInterviewTime(
      input.proposedStartsAt,
      input.now
    );

    if (Result.isFailure(timeCheck)) {
      return Result.fail(timeCheck.failure);
    }
  }

  return Result.succeed({
    proposedDurationMinutes: proposedDuration,
    proposedStartsAt: input.proposedStartsAt ?? null,
    reason: reason.slice(0, reasonMaxLength),
  });
};

export const requestInterviewRescheduleWithClient = async (
  client: InterviewTransactionClient,
  input: {
    actor: Actor;
    applicationId: string;
    interviewId?: string | null | undefined;
    now: Date;
    proposedDurationMinutes?: number | null | undefined;
    proposedStartsAt?: Date | null | undefined;
    reason: string;
  }
) => {
  const draftResult = normalizedRescheduleRequestFor({
    now: input.now,
    proposedDurationMinutes: input.proposedDurationMinutes,
    proposedStartsAt: input.proposedStartsAt,
    reason: input.reason,
  });

  if (Result.isFailure(draftResult)) {
    return Result.fail(draftResult.failure);
  }

  const draft = draftResult.success;
  const recordResult = await loadStudentApplicationForInterview(client, input);

  if (Result.isFailure(recordResult)) {
    return Result.fail(recordResult.failure);
  }

  const record = recordResult.success;
  const statusCheck = studentInterviewableStatusCheck(record.status);

  if (Result.isFailure(statusCheck)) {
    return Result.fail(statusCheck.failure);
  }

  const roundResult = await findStudentRound(client, {
    applicationId: record.id,
    interviewId: input.interviewId,
    now: input.now,
  });

  if (Result.isFailure(roundResult)) {
    return Result.fail(roundResult.failure);
  }

  const round = roundResult.success;

  if (round.cancelledAt !== null) {
    return Result.fail(applicationConflictError("interview_cancelled"));
  }

  if (
    round.rescheduleRequests.some((request) =>
      interviewRescheduleOpen(request.status)
    )
  ) {
    return Result.fail(
      applicationConflictError("interview_reschedule_already_requested")
    );
  }

  const studentResult = requireStudentActorId(input.actor);

  if (Result.isFailure(studentResult)) {
    return Result.fail(studentResult.failure);
  }

  const studentId = studentResult.success;
  const requestSlug = randomUUID();

  await client.orm.public.InterviewRescheduleRequest.create({
    applicationId: record.id,
    interviewId: round.id,
    proposedDurationMinutes: draft.proposedDurationMinutes,
    proposedStartsAt: draft.proposedStartsAt,
    reason: draft.reason,
    requestedById: studentId,
    requestedByRole: "student",
    slug: requestSlug,
    status: "pending",
  });

  const requestRow = await client.orm.public.InterviewRescheduleRequest.with(
    requestFragment(client)
  )
    .where({ slug: requestSlug })
    .firstOrThrow();

  const decodedRequest = Schema.decodeResult(rescheduleRequestRowSchema)(
    requestRow
  );

  if (Result.isFailure(decodedRequest)) {
    return Result.fail(decodedRequest.failure);
  }

  const request = decodedRequest.success;
  const facts = factsFor(record);

  const notice = await noticeFactsFor(client, {
    alternativeStartsAt: draft.proposedStartsAt,
    applicationSlug: record.slug,
    companyName: facts.companyName,
    originalScheduledAt: round.startsAt,
    reason: draft.reason,
    record,
    role: facts.role,
    scheduledAt: round.startsAt,
  });

  return Result.succeed({
    auditEvents: [
      auditEventOf({
        action: "application.interview_reschedule_request",
        actor: input.actor,
        metadata: {
          applicationId: record.slug,
          mode: round.mode,
          originalScheduledAt: round.startsAt.toISOString(),
          proposedDurationMinutes: draft.proposedDurationMinutes,
          proposedStartsAt: draft.proposedStartsAt?.toISOString() ?? null,
          reason: draft.reason,
          requestId: request.slug,
          roundId: String(round.id),
        },
        reason: draft.reason,
        targetId: record.slug,
      }),
    ],
    notice,
    request: requestSummaryOf({ request, status: "pending" }),
  });
};

const requireStudentRequestAccess: (
  application: ApplicationFactsRow,
  actor: Actor
) => InterviewResult<undefined> = (application, actor) => {
  const studentResult = requireStudentActorId(actor);

  if (Result.isFailure(studentResult)) {
    return Result.fail(studentResult.failure);
  }

  if (application.studentId !== studentResult.success) {
    return Result.fail(
      applicationNotFoundError("interview_reschedule_request")
    );
  }

  return Result.succeed(undefined);
};

const requireRepresentativeRequestAccess: (
  client: InterviewTransactionClient,
  application: ApplicationFactsRow,
  actor: Actor
) => Promise<InterviewResult<undefined>> = async (
  client,
  application,
  actor
) => {
  const companyResult = await resolveRepresentativeCompany(client, actor);

  if (Result.isFailure(companyResult)) {
    return Result.fail(companyResult.failure);
  }

  const company = companyResult.success;

  if (application.posting.companyId !== company.id) {
    return Result.fail(
      applicationNotFoundError("interview_reschedule_request")
    );
  }

  if (company.active) {
    return Result.succeed(undefined);
  }

  const usable = recruitmentUsableCheck(application);

  if (Result.isFailure(usable)) {
    return Result.fail(usable.failure);
  }

  return Result.fail(applicationNotFoundError("interview_reschedule_request"));
};

const loadRequestForDecision: (
  client: InterviewTransactionClient,
  input: { actor: Actor; requestId: string; student: boolean }
) => Promise<
  InterviewResult<{
    application: ApplicationFactsRow;
    request: InterviewRescheduleRequestRecord;
    round: InterviewRoundRecord;
  }>
> = async (client, input) => {
  const request = await client.orm.public.InterviewRescheduleRequest.with(
    requestWithInterviewFragment(client)
  )
    .where(slugOrIdWhere(input.requestId))
    .first();

  if (request === null) {
    return Result.fail(
      applicationNotFoundError("interview_reschedule_request")
    );
  }

  const decodedInterview = decodeRoundWithApplication(request.interview);

  if (Result.isFailure(decodedInterview)) {
    return Result.fail(decodedInterview.failure);
  }

  const application: ApplicationFactsRow = decodedInterview.success.application;

  const accessResult = input.student
    ? requireStudentRequestAccess(application, input.actor)
    : await requireRepresentativeRequestAccess(
        client,
        application,
        input.actor
      );

  if (Result.isFailure(accessResult)) {
    return Result.fail(accessResult.failure);
  }

  const decodedRequest = Schema.decodeResult(rescheduleRequestRowSchema)(
    request
  );

  if (Result.isFailure(decodedRequest)) {
    return Result.fail(decodedRequest.failure);
  }

  return Result.succeed({
    application,
    request: decodedRequest.success,
    round: decodedInterview.success.record,
  });
};

const approvedTargetFor = (input: {
  approvedDurationMinutes?: number | null | undefined;
  approvedStartsAt?: Date | null | undefined;
  now: Date;
  request: InterviewRescheduleRequestRecord;
  round: InterviewRoundRecord;
}) => {
  const startsAt =
    input.approvedStartsAt ??
    input.request.proposedStartsAt ??
    input.request.alternativeStartsAt;

  if (startsAt === null || startsAt === undefined) {
    return Result.fail(applicationValidationError("interview_time_invalid"));
  }

  const timeCheck = requireFutureInterviewTime(startsAt, input.now);

  if (Result.isFailure(timeCheck)) {
    return Result.fail(timeCheck.failure);
  }

  const durationResult = requireInterviewDuration(
    input.approvedDurationMinutes ??
      input.request.proposedDurationMinutes ??
      input.request.alternativeDurationMinutes ??
      input.round.durationMinutes
  );

  if (Result.isFailure(durationResult)) {
    return Result.fail(durationResult.failure);
  }

  return Result.succeed({
    duration: durationResult.success,
    startsAt,
  });
};

const applyApprovedReschedule = async (
  client: InterviewTransactionClient,
  input: {
    actor: Actor;
    application: ApplicationFactsRow;
    approvedDurationMinutes?: number | null | undefined;
    approvedStartsAt?: Date | null | undefined;
    auditAction: string;
    decisionReason?: string | null | undefined;
    now: Date;
    request: InterviewRescheduleRequestRecord;
    round: InterviewRoundRecord;
    status: InterviewRescheduleStatus;
    studentDecision: boolean;
  }
) => {
  const targetResult = approvedTargetFor(input);

  if (Result.isFailure(targetResult)) {
    return Result.fail(targetResult.failure);
  }

  const target = targetResult.success;
  const targetStartsAt = target.startsAt;
  const { duration } = target;
  const actorId = actorBigIntId(input.actor);

  await client.orm.public.InterviewRound.where({
    id: input.round.id,
  }).updateFirst({
    durationMinutes: duration,
    rsvpAt: null,
    scheduleVersion: input.round.scheduleVersion + 1,
    startsAt: targetStartsAt,
    updatedAt: input.now,
  });
  await client.orm.public.InterviewRescheduleRequest.where({
    id: input.request.id,
  }).updateFirst({
    alternativeDurationMinutes:
      input.request.alternativeDurationMinutes ?? null,
    alternativeStartsAt: input.request.alternativeStartsAt ?? null,
    decidedAt: input.now,
    decidedById: actorId,
    decisionReason: trimmedOrNull(input.decisionReason, reasonMaxLength),
    proposedDurationMinutes:
      input.request.proposedStartsAt === null
        ? duration
        : input.request.proposedDurationMinutes,
    proposedStartsAt: input.request.proposedStartsAt ?? targetStartsAt,
    status: input.status,
    updatedAt: input.now,
  });

  const refreshed = await client.orm.public.InterviewRound.with(
    roundFragment(client)
  )
    .where({ id: input.round.id })
    .firstOrThrow();

  const decoded = decodeRound(refreshed);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const round = decoded.success;
  const facts = factsFor(input.application);

  const warnings = await overlapWarningsForRound(client, {
    companyId: input.application.posting.company.id,
    durationMinutes: round.durationMinutes,
    roundId: round.id,
    startsAt: round.startsAt,
    studentId: input.application.studentId,
  });

  await scheduleRoundReminders(client, {
    application: input.application,
    now: input.now,
    record: round,
  });

  const notice = await noticeFactsFor(client, {
    applicationSlug: input.application.slug,
    companyName: facts.companyName,
    originalScheduledAt: input.round.startsAt,
    reason: input.decisionReason ?? null,
    record: input.application,
    role: facts.role,
    scheduledAt: round.startsAt,
  });

  const request = requestSummaryOf({
    decidedAt: input.now,
    decisionReason: trimmedOrNull(input.decisionReason, reasonMaxLength),
    overrideDuration: duration,
    overrideStartsAt: targetStartsAt,
    request: input.request,
    status: input.status,
  });

  return Result.succeed({
    applicationId: input.application.slug,
    auditEvents: [
      auditEventOf({
        action: input.auditAction,
        actor: input.actor,
        metadata: {
          applicationId: input.application.slug,
          approvedBy: input.studentDecision ? "student" : "representative",
          durationMinutes: round.durationMinutes,
          previousScheduledAt: input.round.startsAt.toISOString(),
          requestId: input.request.slug,
          roundId: String(round.id),
          roundNumber: round.roundNumber,
          scheduledAt: round.startsAt.toISOString(),
          scheduleVersion: round.scheduleVersion,
        },
        reason: input.decisionReason ?? null,
        targetId: input.application.slug,
      }),
    ],
    interview: interviewSummaryOf(round, warnings),
    notice,
    request,
  } satisfies InterviewDecisionOutcome);
};

const proposeAlternativeWithClient = async (
  client: InterviewTransactionClient,
  input: {
    actor: Actor;
    application: ApplicationFactsRow;
    decisionReason: string | null;
    durationMinutes?: number | null | undefined;
    now: Date;
    request: InterviewRescheduleRequestRecord;
    round: InterviewRoundRecord;
    startsAt?: Date | null | undefined;
  }
) => {
  const alternativeStartsAt =
    input.startsAt ??
    input.request.proposedStartsAt ??
    input.request.alternativeStartsAt;

  if (alternativeStartsAt === null || alternativeStartsAt === undefined) {
    return Result.fail(
      applicationValidationError("interview_alternative_time_invalid")
    );
  }

  const timeCheck = requireFutureInterviewTime(alternativeStartsAt, input.now);

  if (Result.isFailure(timeCheck)) {
    return Result.fail(timeCheck.failure);
  }

  const durationResult = requireInterviewDuration(
    input.durationMinutes ??
      input.request.proposedDurationMinutes ??
      input.request.alternativeDurationMinutes ??
      input.round.durationMinutes
  );

  if (Result.isFailure(durationResult)) {
    return Result.fail(durationResult.failure);
  }

  const duration = durationResult.success;

  const actorId = actorBigIntId(input.actor);

  await client.orm.public.InterviewRescheduleRequest.where({
    id: input.request.id,
  }).updateFirst({
    alternativeDurationMinutes: duration,
    alternativeStartsAt,
    decidedAt: input.now,
    decidedById: actorId,
    decisionReason: input.decisionReason,
    status: "alternative_proposed",
    updatedAt: input.now,
  });

  const facts = factsFor(input.application);

  const notice = await noticeFactsFor(client, {
    alternativeStartsAt,
    applicationSlug: input.application.slug,
    companyName: facts.companyName,
    originalScheduledAt: input.round.startsAt,
    reason: input.decisionReason,
    record: input.application,
    role: facts.role,
    scheduledAt: input.round.startsAt,
  });

  const request = requestSummaryOf({
    decidedAt: input.now,
    decisionReason: input.decisionReason,
    overrideDuration: duration,
    overrideStartsAt: alternativeStartsAt,
    request: input.request,
    status: "alternative_proposed",
  });

  return Result.succeed({
    applicationId: input.application.slug,
    auditEvents: [
      auditEventOf({
        action: "application.interview_reschedule_alternative",
        actor: input.actor,
        metadata: {
          alternativeDurationMinutes: duration,
          alternativeStartsAt: alternativeStartsAt.toISOString(),
          applicationId: input.application.slug,
          decisionReason: input.decisionReason,
          requestId: input.request.slug,
          roundId: String(input.round.id),
          scheduledAt: input.round.startsAt.toISOString(),
        },
        reason: input.decisionReason,
        targetId: input.application.slug,
      }),
    ],
    interview: interviewSummaryOf(input.round),
    notice,
    request,
  } satisfies InterviewDecisionOutcome);
};

const declineRescheduleWithClient = async (
  client: InterviewTransactionClient,
  input: {
    actor: Actor;
    application: ApplicationFactsRow;
    decisionReason: string | null;
    now: Date;
    request: InterviewRescheduleRequestRecord;
    round: InterviewRoundRecord;
  }
) => {
  if ((input.decisionReason?.length ?? 0) < reasonMinLength) {
    return Result.fail(applicationValidationError("reason_too_short"));
  }

  const actorId = actorBigIntId(input.actor);

  await client.orm.public.InterviewRescheduleRequest.where({
    id: input.request.id,
  }).updateFirst({
    decidedAt: input.now,
    decidedById: actorId,
    decisionReason: input.decisionReason,
    status: "declined",
    updatedAt: input.now,
  });

  const facts = factsFor(input.application);

  const notice = await noticeFactsFor(client, {
    applicationSlug: input.application.slug,
    companyName: facts.companyName,
    originalScheduledAt: input.round.startsAt,
    reason: input.decisionReason,
    record: input.application,
    role: facts.role,
    scheduledAt: input.round.startsAt,
  });

  return Result.succeed({
    applicationId: input.application.slug,
    auditEvents: [
      auditEventOf({
        action: "application.interview_reschedule_decline",
        actor: input.actor,
        metadata: {
          applicationId: input.application.slug,
          decisionReason: input.decisionReason,
          requestId: input.request.slug,
          roundId: String(input.round.id),
          scheduledAt: input.round.startsAt.toISOString(),
        },
        reason: input.decisionReason,
        targetId: input.application.slug,
      }),
    ],
    interview: interviewSummaryOf(input.round),
    notice,
    request: requestSummaryOf({
      decidedAt: input.now,
      decisionReason: input.decisionReason,
      request: input.request,
      status: "declined",
    }),
  } satisfies InterviewDecisionOutcome);
};

export const decideInterviewRescheduleWithClient = async (
  client: InterviewTransactionClient,
  input: {
    actor: Actor;
    decision: "alternative" | "approve" | "decline";
    decisionReason?: string | null | undefined;
    durationMinutes?: number | null | undefined;
    now: Date;
    requestId: string;
    startsAt?: Date | null | undefined;
  }
) => {
  const loaded = await loadRequestForDecision(client, {
    actor: input.actor,
    requestId: input.requestId,
    student: false,
  });

  if (Result.isFailure(loaded)) {
    return Result.fail(loaded.failure);
  }

  const { application, request, round } = loaded.success;
  const usable = recruitmentUsableCheck(application);

  if (Result.isFailure(usable)) {
    return Result.fail(usable.failure);
  }

  const statusCheck = interviewableStatusCheck(application.status);

  if (Result.isFailure(statusCheck)) {
    return Result.fail(statusCheck.failure);
  }

  if (round.cancelledAt !== null) {
    return Result.fail(applicationConflictError("interview_cancelled"));
  }

  if (request.status !== "pending") {
    return Result.fail(
      applicationConflictError("interview_reschedule_not_pending")
    );
  }

  if (input.decision === "approve") {
    return await applyApprovedReschedule(client, {
      actor: input.actor,
      application,
      approvedDurationMinutes: input.durationMinutes,
      approvedStartsAt: input.startsAt,
      auditAction: "application.interview_reschedule_approve",
      decisionReason: input.decisionReason,
      now: input.now,
      request,
      round,
      status: "approved",
      studentDecision: false,
    });
  }

  const decisionReason = trimmedOrNull(input.decisionReason, reasonMaxLength);

  if (input.decision === "alternative") {
    return await proposeAlternativeWithClient(client, {
      actor: input.actor,
      application,
      decisionReason,
      durationMinutes: input.durationMinutes,
      now: input.now,
      request,
      round,
      startsAt: input.startsAt,
    });
  }

  return await declineRescheduleWithClient(client, {
    actor: input.actor,
    application,
    decisionReason,
    now: input.now,
    request,
    round,
  });
};

export const respondInterviewAlternativeWithClient = async (
  client: InterviewTransactionClient,
  input: {
    actor: Actor;
    decisionReason?: string | null | undefined;
    now: Date;
    requestId: string;
    response: "accept" | "decline";
  }
) => {
  const loaded = await loadRequestForDecision(client, {
    actor: input.actor,
    requestId: input.requestId,
    student: true,
  });

  if (Result.isFailure(loaded)) {
    return Result.fail(loaded.failure);
  }

  const { application, request, round } = loaded.success;
  const statusCheck = studentInterviewableStatusCheck(application.status);

  if (Result.isFailure(statusCheck)) {
    return Result.fail(statusCheck.failure);
  }

  if (round.cancelledAt !== null) {
    return Result.fail(applicationConflictError("interview_cancelled"));
  }

  if (
    request.status !== "alternative_proposed" ||
    request.alternativeStartsAt === null
  ) {
    return Result.fail(
      applicationConflictError("interview_reschedule_alternative_unavailable")
    );
  }

  if (input.response === "accept") {
    return await applyApprovedReschedule(client, {
      actor: input.actor,
      application,
      approvedDurationMinutes: request.alternativeDurationMinutes,
      approvedStartsAt: request.alternativeStartsAt,
      auditAction: "application.interview_reschedule_accept",
      decisionReason: input.decisionReason,
      now: input.now,
      request,
      round,
      status: "approved",
      studentDecision: true,
    });
  }

  const decisionReason = trimmedOrNull(input.decisionReason, reasonMaxLength);
  const actorId = actorBigIntId(input.actor);

  await client.orm.public.InterviewRescheduleRequest.where({
    id: request.id,
  }).updateFirst({
    decidedAt: input.now,
    decidedById: actorId,
    decisionReason,
    status: "declined",
    updatedAt: input.now,
  });

  const facts = factsFor(application);

  const notice = await noticeFactsFor(client, {
    applicationSlug: application.slug,
    companyName: facts.companyName,
    originalScheduledAt: round.startsAt,
    reason: decisionReason,
    record: application,
    role: facts.role,
    scheduledAt: round.startsAt,
  });

  return Result.succeed({
    applicationId: application.slug,
    auditEvents: [
      auditEventOf({
        action: "application.interview_reschedule_decline",
        actor: input.actor,
        metadata: {
          applicationId: application.slug,
          decisionReason,
          requestedBy: "student",
          requestId: request.slug,
          roundId: String(round.id),
          scheduledAt: round.startsAt.toISOString(),
        },
        reason: decisionReason,
        targetId: application.slug,
      }),
    ],
    interview: interviewSummaryOf(round),
    notice,
    request: requestSummaryOf({
      decidedAt: input.now,
      decisionReason,
      request,
      status: "declined",
    }),
  } satisfies InterviewDecisionOutcome);
};

const attendanceOutcomeValue: (
  outcome: string
) => InterviewResult<"absent" | "completed"> = (outcome) =>
  outcome === "completed" || outcome === "absent"
    ? Result.succeed(outcome)
    : Result.fail(
        applicationValidationError("interview_attendance_outcome_invalid")
      );

export const recordInterviewAttendanceWithClient = async (
  client: InterviewTransactionClient,
  input: {
    actor: Actor;
    interviewId: string;
    note?: string | null | undefined;
    now: Date;
    outcome: string;
  }
) => {
  const outcomeResult = attendanceOutcomeValue(input.outcome);

  if (Result.isFailure(outcomeResult)) {
    return Result.fail(outcomeResult.failure);
  }

  const outcome = outcomeResult.success;
  const loaded = await loadOwnedRepresentativeRound(client, input);

  if (Result.isFailure(loaded)) {
    return Result.fail(loaded.failure);
  }

  const { application, record } = loaded.success;

  if (record.cancelledAt !== null) {
    return Result.fail(applicationConflictError("interview_cancelled"));
  }

  if (record.attendanceOutcome !== null) {
    return Result.fail(
      applicationConflictError("interview_attendance_already_recorded")
    );
  }

  await client.orm.public.InterviewRound.where({ id: record.id }).updateFirst({
    attendanceNote: trimmedOrNull(input.note, reasonMaxLength),
    attendanceOutcome: outcome,
    attendanceRecordedAt: input.now,
    attendanceRecordedById: actorBigIntId(input.actor),
    updatedAt: input.now,
  });

  const refreshed = await client.orm.public.InterviewRound.with(
    roundFragment(client)
  )
    .where({ id: record.id })
    .firstOrThrow();

  const decoded = decodeRound(refreshed);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const round = decoded.success;
  const facts = factsFor(application);

  const notice = await noticeFactsFor(client, {
    applicationSlug: application.slug,
    companyName: facts.companyName,
    record: application,
    role: facts.role,
    scheduledAt: round.startsAt,
  });

  return Result.succeed({
    applicationId: application.slug,
    auditEvents: [
      auditEventOf({
        action: "application.interview_attendance",
        actor: input.actor,
        metadata: {
          applicationId: application.slug,
          attendanceNote: round.attendanceNote,
          outcome,
          roundId: String(round.id),
          roundNumber: round.roundNumber,
          scheduledAt: round.startsAt.toISOString(),
        },
        targetId: application.slug,
      }),
    ],
    interview: interviewSummaryForRoundOnly(round),
    notice,
  } satisfies InterviewMutationOutcome);
};

const interviewSummaryForRoundOnly = (record: InterviewRoundRecord) =>
  interviewSummaryOf(record);

export const cancelFutureInterviewsWithClient: (
  client: InterviewTransactionClient,
  input: {
    actorId: string | null;
    actorRole: string;
    applicationIds?: readonly bigint[] | undefined;
    companyId?: bigint | undefined;
    kind: InterviewCancellationKindValue;
    now: Date;
    postingId?: bigint | undefined;
    reason: string;
    studentId?: bigint | undefined;
  }
) => Promise<InterviewResult<InterviewCancellationOutcome>> = async (
  client,
  input
) => {
  const { applicationIds, companyId, postingId, studentId } = input;

  if (applicationIds !== undefined && applicationIds.length === 0) {
    return Result.succeed({
      auditEvents: [],
      cancellations: [],
      cancelledCount: 0,
      remindersCancelled: 0,
    });
  }

  if (
    applicationIds === undefined &&
    postingId === undefined &&
    studentId === undefined &&
    companyId === undefined
  ) {
    return Result.succeed({
      auditEvents: [],
      cancellations: [],
      cancelledCount: 0,
      remindersCancelled: 0,
    });
  }

  const affectedInputs = await client.orm.public.InterviewRound.with(
    roundWithApplicationFragment(client)
  )
    .where({ cancelledAt: null })
    .with(
      (q) =>
        applicationIds !== undefined &&
        q.where((x) => x.application.some((a) => a.id.in([...applicationIds])))
    )
    .with(
      (q) =>
        postingId !== undefined &&
        q.where((x) => x.application.some((a) => a.postingId.eq(postingId)))
    )
    .with(
      (q) =>
        studentId !== undefined &&
        q.where((x) => x.application.some((a) => a.studentId.eq(studentId)))
    )
    .with(
      (q) =>
        companyId !== undefined &&
        q.where((x) =>
          x.application.some((a) =>
            a.posting.some((posting) => posting.companyId.eq(companyId))
          )
        )
    )
    .orderBy([(x) => x.startsAt.asc(), (x) => x.id.asc()])
    .all();

  const decodedAffected = Result.all(
    affectedInputs.map((row) => decodeRoundWithApplication(row))
  );

  if (Result.isFailure(decodedAffected)) {
    return Result.fail(decodedAffected.failure);
  }

  const affected = decodedAffected.success;

  await closeOpenRequests(client, {
    decidedById: input.actorId === null ? null : toBigIntId(input.actorId),
    decisionReason: input.reason.slice(0, reasonMaxLength),
    interviewIds: affected.map((entry) => entry.record.id),
    now: input.now,
    status: "cancelled",
  });

  const applicationSlugs = [
    ...new Set(affected.map((entry) => entry.application.slug)),
  ];

  const deletedReminders =
    applicationSlugs.length === 0
      ? 0
      : await client.orm.public.Job.where((x) =>
          or(
            ...applicationSlugs.map((slug) =>
              x.idempotencyKey.like(`interview-reminder:${slug}:%`)
            )
          )
        )
          .where((x) => x.status.in(["pending", "retry"]))
          .where({ subjectType: "application" })
          .deleteAndCount();

  const rows = affected.filter((entry) => entry.record.startsAt > input.now);

  if (rows.length === 0) {
    return Result.succeed({
      auditEvents: [],
      cancellations: [],
      cancelledCount: 0,
      remindersCancelled: deletedReminders,
    });
  }

  const roundIds = rows.map((entry) => entry.record.id);

  await client.orm.public.InterviewRound.where({ cancelledAt: null })
    .where((x) => x.id.in(roundIds))
    .updateAndCount({
      cancelKind: input.kind,
      cancelReason: input.reason.slice(0, reasonMaxLength),
      cancelledAt: input.now,
      updatedAt: input.now,
    });

  const auditEvents: ApplicationAuditEvent[] = [];
  const cancellations: CancelledInterviewNotice[] = [];
  const applicationsByCompany = new Map<bigint, ApplicationFactsRow>();

  for (const row of rows) {
    applicationsByCompany.set(
      row.application.posting.companyId,
      row.application
    );
  }

  const recipientEntries = await Effect.runPromise(
    Effect.forEach(
      [...applicationsByCompany.entries()],
      ([companyKey, application]) =>
        Effect.promise(async () => ({
          companyId: companyKey,
          recipients: await recipientsForRecord(client, application),
        })),
      { concurrency: "unbounded" }
    )
  );

  const recipientsByCompany = new Map(
    recipientEntries.map(
      (entry) => [entry.companyId, entry.recipients] as const
    )
  );

  for (const entry of rows) {
    const application: ApplicationFactsRow = entry.application;
    const round = entry.record;

    if (round === undefined) {
      continue;
    }

    const facts = factsFor(application);

    const recipients =
      recipientsByCompany.get(application.posting.companyId) ?? [];

    auditEvents.push({
      action: "application.interview_cancel",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: {
        applicationId: application.slug,
        cancelKind: input.kind,
        cancelledAt: input.now.toISOString(),
        mode: round.mode,
        roundId: String(round.id),
        roundNumber: round.roundNumber,
        scheduledAt: round.startsAt.toISOString(),
      },
      outcome: "done",
      reason: input.reason.slice(0, reasonMaxLength),
      targetId: application.slug,
      targetType: "application",
    });
    cancellations.push({
      applicationId: application.slug,
      cancelKind: input.kind,
      companyName: facts.companyName,
      reason: input.reason.slice(0, reasonMaxLength),
      representatives: recipients,
      role: facts.role,
      roundId: String(round.id),
      roundNumber: round.roundNumber,
      scheduledAt: round.startsAt.toISOString(),
      student: {
        email: application.student.email,
        userId: String(application.student.id),
      },
    });
  }

  return Result.succeed({
    auditEvents,
    cancellations,
    cancelledCount: rows.length,
    remindersCancelled: deletedReminders,
  });
};
