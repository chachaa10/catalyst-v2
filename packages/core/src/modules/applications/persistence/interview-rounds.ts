import { createHash, randomUUID } from "node:crypto";

import type {
  ApplicationStatus as DbApplicationStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import {
  applicationConflictError,
  applicationNotFoundError,
  applicationValidationError,
} from "@core/modules/applications/application/application-errors";
import type {
  ApplicationAuditEvent,
  ApplicationNoticeRecipient,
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
import { isNumericId, toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { Option, Result, Schema } from "effect";

export type InterviewTransactionClient = Parameters<
  Parameters<DatabaseClient["$transaction"]>[0]
>[0];

const nullableDate = Schema.NullOr(Schema.Date);
const nullableString = Schema.NullOr(Schema.String);
const nullableBigInt = Schema.NullOr(Schema.BigInt);
const nullableFinite = Schema.NullOr(Schema.Finite);

const termsTitleSchema = Schema.Struct({ title: Schema.String });

const termsTitleOf = (value: Prisma.JsonValue | null) => {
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

export interface InterviewNoticeFacts {
  readonly alternativeStartsAt?: string | null;
  readonly applicationId: string;
  readonly companyName: string;
  readonly originalScheduledAt?: string | null;
  readonly reason?: string | null;
  readonly representatives: readonly ApplicationNoticeRecipient[];
  readonly role: string;
  readonly scheduledAt: string;
  readonly student: ApplicationNoticeRecipient;
}

export interface CancelledInterviewNotice extends InterviewNoticeFacts {
  readonly cancelKind: InterviewCancellationKindValue;
  readonly roundId: string;
  readonly roundNumber: number;
}

type InterviewCancellationKindValue =
  | "withdrawal"
  | "rejection"
  | "competing_closure"
  | "takedown"
  | "vacancy"
  | "representative";

export interface InterviewMutationOutcome {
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

const roundSelect = {
  applicationId: true,
  attendanceNote: true,
  attendanceOutcome: true,
  attendanceRecordedAt: true,
  attendanceRecordedById: true,
  cancelKind: true,
  cancelReason: true,
  cancelledAt: true,
  createdAt: true,
  createdById: true,
  durationMinutes: true,
  id: true,
  instructions: true,
  location: true,
  mode: true,
  originalDurationMinutes: true,
  originalStartsAt: true,
  phoneContact: true,
  rescheduleRequests: {
    orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
    select: {
      alternativeDurationMinutes: true,
      alternativeStartsAt: true,
      applicationId: true,
      createdAt: true,
      decidedAt: true,
      decidedById: true,
      decisionReason: true,
      id: true,
      interviewId: true,
      proposedDurationMinutes: true,
      proposedStartsAt: true,
      reason: true,
      requestedById: true,
      requestedByRole: true,
      slug: true,
      status: true,
      updatedAt: true,
    },
  },
  roundNumber: true,
  rsvpAt: true,
  scheduleVersion: true,
  slug: true,
  startsAt: true,
  title: true,
  updatedAt: true,
  videoLink: true,
} satisfies Prisma.InterviewRoundSelect;

const slugOrIdWhere = (value: string) => {
  const trimmed = value.trim();

  if (isNumericId(trimmed)) {
    return { OR: [{ slug: trimmed }, { id: BigInt(trimmed) }] };
  }

  return { slug: trimmed };
};

const trimmedOrNull = (value: string | null | undefined, max: number) => {
  const text = value?.trim() ?? "";

  return text.length === 0 ? null : text.slice(0, max);
};

const actorBigIntId = (actor: Actor) => toBigIntId(actor.userId);

const requireInterviewDuration = (value: number | null | undefined) => {
  const duration = interviewDurationValue(value);

  if (duration === null) {
    throw applicationValidationError("interview_duration_invalid");
  }

  return duration;
};

const requireFutureInterviewTime = (value: Date, now: Date) => {
  if (Number.isNaN(value.getTime()) || value.getTime() <= now.getTime()) {
    throw applicationValidationError("interview_time_invalid");
  }
};

const validateInterviewDetails = (input: {
  instructions?: string | null | undefined;
  location?: string | null | undefined;
  phoneContact?: string | null | undefined;
  title?: string | null | undefined;
  videoLink?: string | null | undefined;
}) => {
  if ((input.title?.trim().length ?? 0) > interviewTitleMaxLength) {
    throw applicationValidationError("interview_title_too_long");
  }

  if (
    (input.instructions?.trim().length ?? 0) > interviewInstructionsMaxLength
  ) {
    throw applicationValidationError("interview_instructions_too_long");
  }

  if ((input.location?.trim().length ?? 0) > interviewLocationMaxLength) {
    throw applicationValidationError("interview_mode_detail_invalid");
  }

  if (
    (input.phoneContact?.trim().length ?? 0) > interviewPhoneContactMaxLength
  ) {
    throw applicationValidationError("interview_mode_detail_invalid");
  }

  if ((input.videoLink?.trim().length ?? 0) > interviewVideoLinkMaxLength) {
    throw applicationValidationError("interview_mode_detail_invalid");
  }
};

const resolveRepresentativeCompany = async (
  client: InterviewTransactionClient,
  actor: Actor
) => {
  if (
    actor.role !== "company_representative" ||
    actor.scopeType !== "company" ||
    actor.scopeId === null ||
    actor.scopeId.length === 0
  ) {
    throw applicationNotFoundError("application");
  }

  const actorId = actorBigIntId(actor);

  if (actorId === null) {
    throw applicationNotFoundError("application");
  }

  const company = await client.company.findFirst({
    select: {
      employerUserId: true,
      id: true,
      registeredName: true,
      slug: true,
    },
    where: slugOrIdWhere(actor.scopeId),
  });

  if (company === null) {
    throw applicationNotFoundError("application");
  }

  if (company.employerUserId === actorId) {
    return { ...company, active: true };
  }

  const claim = await client.employerClaim.findFirst({
    select: { id: true },
    where: { claimantId: actorId, companyId: company.id, status: "approved" },
  });

  if (claim !== null) {
    return { ...company, active: true };
  }

  const representative = await client.companyRepresentative.findFirst({
    select: { id: true },
    where: { companyId: company.id, status: "active", userId: actorId },
  });

  return { ...company, active: representative !== null };
};

const requireStudentActorId = (actor: Actor) => {
  if (actor.role !== "student") {
    throw applicationNotFoundError("application");
  }

  const studentId = actorBigIntId(actor);

  if (studentId === null) {
    throw applicationNotFoundError("application");
  }

  return studentId;
};

const applicationFactsSelect = {
  id: true,
  slug: true,
  status: true,
  studentId: true,
  termsSnapshot: true,
  posting: {
    select: {
      company: {
        select: {
          companyRepresentatives: {
            select: { email: true, userId: true },
            where: { status: "active", userId: { not: null } },
          },
          employerUserId: true,
          id: true,
          registeredName: true,
          slug: true,
          vacantAt: true,
        },
      },
      companyId: true,
      id: true,
      positionTitle: true,
      slug: true,
      takedownStatus: true,
    },
  },
  student: {
    select: { email: true, id: true, name: true, role: true },
  },
} as const;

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
  termsSnapshot: Prisma.JsonValue | null;
}

const readApplicationFacts = async (
  client: InterviewTransactionClient,
  ref: string
) => {
  const record = await client.application.findFirst({
    select: applicationFactsSelect,
    where: slugOrIdWhere(ref),
  });

  if (record === null) {
    throw applicationNotFoundError("application");
  }

  const facts: ApplicationFactsRow = record;

  return facts;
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

const requireApplicationCompany = async (
  client: InterviewTransactionClient,
  actor: Actor,
  applicationRef: string
) => {
  const company = await resolveRepresentativeCompany(client, actor);
  const record = await readApplicationFacts(client, applicationRef);

  if (record.posting.companyId !== company.id) {
    throw applicationNotFoundError("application");
  }

  if (!company.active) {
    requireRecruitmentUsable(record);
    throw applicationNotFoundError("application");
  }

  return { company, facts: factsFor(record), record };
};

const takedownActiveStatuses = ["taken_down", "pending_review", "returned"];

const postingTakedownActive = (status: string | null | undefined) =>
  takedownActiveStatuses.some((value) => value === status);

const requireRecruitmentUsable = (record: ApplicationFactsRow) => {
  if (postingTakedownActive(record.posting.takedownStatus)) {
    throw applicationConflictError("posting_taken_down");
  }

  if (record.posting.company.vacantAt !== null) {
    throw applicationConflictError("company_vacant");
  }
};

const interviewableStatuses: ReadonlySet<DbApplicationStatus> = new Set([
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_declined",
  "expired",
]);

const requireInterviewableStatus = (status: DbApplicationStatus) => {
  if (!interviewableStatuses.has(status)) {
    throw applicationConflictError("application_interview_transition_invalid");
  }
};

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

  const users = await client.user.findMany({
    orderBy: { id: "asc" },
    select: { email: true, id: true },
    where: { id: { in: [...representativeIds] } },
  });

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
  const rows = await client.application.findMany({
    where: { slug: { in: [...slugs] } },
    select: applicationFactsSelect,
  });

  const targets = await Promise.all(
    rows.map(async (row) => {
      const recipients = await recipientsForRecord(client, row);

      return recipients.map((recipient) => ({
        applicationId: row.slug,
        student: row.student.name,
        role: row.posting.positionTitle,
        recipient,
      }));
    })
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

type InterviewRoundRow = Prisma.InterviewRoundGetPayload<{
  select: typeof roundSelect;
}>;

const decodeRound = (row: InterviewRoundRow) =>
  decodeRowResult(interviewRoundRowSchema, row);

const loadRound = async (
  client: InterviewTransactionClient,
  interviewId: string
) => {
  const row = await client.interviewRound.findFirst({
    select: {
      ...roundSelect,
      application: {
        select: applicationFactsSelect,
      },
    },
    where: slugOrIdWhere(interviewId),
  });

  if (row === null) {
    throw applicationNotFoundError("interview");
  }

  const decoded = decodeRound(row);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed({
    record: decoded.success,
    application: row.application,
  });
};

export const interviewSummaryOf = (
  record: InterviewRoundRecord,
  warnings?: InterviewRoundWarnings
) => {
  const overlapWarnings: InterviewRoundWarnings = warnings ?? {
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

  const rows = await client.interviewRound.findMany({
    orderBy: [{ startsAt: "asc" }, { roundNumber: "asc" }, { id: "asc" }],
    select: roundSelect,
    where: { applicationId: { in: [...applicationIds] } },
  });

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

export const overlapWarningsForRound = async (
  client: InterviewTransactionClient,
  input: {
    companyId: bigint;
    durationMinutes: number;
    roundId: bigint;
    startsAt: Date;
    studentId: bigint;
  }
) => {
  const windowStart = new Date(input.startsAt.getTime() - 480 * 60_000);

  const windowEnd = new Date(
    input.startsAt.getTime() + input.durationMinutes * 60_000
  );

  const candidates = await client.interviewRound.findMany({
    orderBy: { id: "asc" },
    select: {
      application: {
        select: {
          posting: { select: { companyId: true } },
          studentId: true,
        },
      },
      durationMinutes: true,
      id: true,
      startsAt: true,
    },
    where: {
      cancelledAt: null,
      id: { not: input.roundId },
      startsAt: { gte: windowStart, lt: windowEnd },
      application: {
        OR: [
          { posting: { companyId: input.companyId } },
          { studentId: input.studentId },
        ],
      },
    },
  });

  let representativeConflict = false;
  let studentConflict = false;

  for (const candidate of candidates) {
    const overlaps = intervalsOverlap({
      leftDurationMinutes: input.durationMinutes,
      leftStartsAt: input.startsAt,
      rightDurationMinutes: candidate.durationMinutes,
      rightStartsAt: candidate.startsAt,
    });

    if (!overlaps) {
      continue;
    }

    if (candidate.application.posting.companyId === input.companyId) {
      representativeConflict = true;
    }

    if (candidate.application.studentId === input.studentId) {
      studentConflict = true;
    }
  }

  return { representativeConflict, studentConflict };
};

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
  const summaries = await Promise.all(
    input.records.map(async (record) => {
      const warnings =
        record.cancelledAt === null
          ? await overlapWarningsForRound(client, {
              companyId: input.application.posting.companyId,
              durationMinutes: record.durationMinutes,
              roundId: record.id,
              startsAt: record.startsAt,
              studentId: input.application.studentId,
            })
          : { representativeConflict: false, studentConflict: false };

      return interviewSummaryOf(record, warnings);
    })
  );

  return summaries;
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
) => {
  const deleted = await client.job.deleteMany({
    where: {
      idempotencyKey: {
        startsWith: reminderPrefixFor(applicationSlug, roundSlug),
      },
      status: { in: ["pending", "retry"] },
      subjectType: "application",
    },
  });

  return deleted.count;
};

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

  const jobs = [];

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

      jobs.push(
        client.job.upsert({
          create: {
            idempotencyKey,
            jobType: "email_notification",
            nextAttemptAt: lead.reminderAt,
            payload: {
              recipientEmail: recipient.email,
              template,
              variables,
            },
            status: "pending",
            subjectId: input.application.id,
            subjectSlug: input.application.slug,
            subjectType: "application",
          },
          update: {
            nextAttemptAt: lead.reminderAt,
            payload: {
              recipientEmail: recipient.email,
              template,
              variables,
            },
            status: "pending",
          },
          where: { idempotencyKey },
        })
      );
    }
  }

  await Promise.all(jobs);

  return jobs.length;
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
    throw applicationValidationError("interview_mode_detail_invalid");
  }

  validateInterviewDetails(input);
  requireFutureInterviewTime(input.startsAt, input.now);
  const durationMinutes = requireInterviewDuration(input.durationMinutes);

  const { facts, record } = await requireApplicationCompany(
    client,
    input.actor,
    input.applicationId
  );

  requireRecruitmentUsable(record);
  requireInterviewableStatus(record.status);

  const actorId = actorBigIntId(input.actor);

  const maximum = await client.interviewRound.aggregate({
    _max: { roundNumber: true },
    where: { applicationId: record.id },
  });

  const roundNumber = (maximum._max.roundNumber ?? 0) + 1;

  await client.interviewRound.create({
    data: {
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
    },
    select: { id: true },
  });

  const created = await client.interviewRound.findFirstOrThrow({
    select: roundSelect,
    where: { applicationId: record.id, roundNumber },
  });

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

const loadOwnedRepresentativeRound = async (
  client: InterviewTransactionClient,
  input: { actor: Actor; interviewId: string }
) => {
  const company = await resolveRepresentativeCompany(client, input.actor);
  const loaded = await loadRound(client, input.interviewId);

  if (Result.isFailure(loaded)) {
    return Result.fail(loaded.failure);
  }

  const { application, record } = loaded.success;

  if (application.posting.companyId !== company.id) {
    throw applicationNotFoundError("interview");
  }

  if (!company.active) {
    requireRecruitmentUsable(application);
    throw applicationNotFoundError("interview");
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

  const updated = await client.interviewRescheduleRequest.updateMany({
    data: {
      decidedAt: input.now,
      decidedById: input.decidedById,
      decisionReason: input.decisionReason,
      status: input.status,
    },
    where: {
      interviewId: { in: [...input.interviewIds] },
      status: { in: ["pending", "alternative_proposed"] },
    },
  });

  return updated.count;
};

export const changeInterviewRoundWithClient = async (
  client: InterviewTransactionClient,
  input: {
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
) => {
  const reason = input.reason.trim();

  if (reason.length < reasonMinLength) {
    throw applicationValidationError("reason_too_short");
  }

  validateInterviewDetails(input);

  if (
    input.mode !== undefined &&
    !interviewModes.some((mode) => mode === input.mode)
  ) {
    throw applicationValidationError("interview_mode_detail_invalid");
  }

  const loaded = await loadOwnedRepresentativeRound(client, input);

  if (Result.isFailure(loaded)) {
    return Result.fail(loaded.failure);
  }

  const { application, record } = loaded.success;
  requireRecruitmentUsable(application);
  requireInterviewableStatus(application.status);

  if (record.cancelledAt !== null) {
    throw applicationConflictError("interview_cancelled");
  }

  const nextStartsAt = input.startsAt ?? record.startsAt;
  requireFutureInterviewTime(nextStartsAt, input.now);

  const nextDuration =
    input.durationMinutes === undefined || input.durationMinutes === null
      ? record.durationMinutes
      : requireInterviewDuration(input.durationMinutes);

  const { now } = input;
  const actorId = actorBigIntId(input.actor);

  await closeOpenRequests(client, {
    decidedById: actorId,
    decisionReason: "The representative changed the interview time directly.",
    interviewIds: [record.id],
    now,
    status: "withdrawn",
  });

  await client.interviewRound.update({
    data: {
      durationMinutes: nextDuration,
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
      startsAt: nextStartsAt,
      title:
        input.title === undefined
          ? record.title
          : trimmedOrNull(input.title, interviewTitleMaxLength),
      updatedAt: now,
      videoLink:
        input.videoLink === undefined
          ? record.videoLink
          : trimmedOrNull(input.videoLink, interviewVideoLinkMaxLength),
    },
    where: { id: record.id },
  });

  const refreshed = await client.interviewRound.findUniqueOrThrow({
    select: roundSelect,
    where: { id: record.id },
  });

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
    throw applicationValidationError("reason_too_short");
  }

  const loaded = await loadOwnedRepresentativeRound(client, input);

  if (Result.isFailure(loaded)) {
    return Result.fail(loaded.failure);
  }

  const { application, record } = loaded.success;

  if (record.cancelledAt !== null) {
    throw applicationConflictError("interview_cancelled");
  }

  const { now } = input;

  await client.interviewRound.update({
    data: {
      cancelKind: "representative",
      cancelReason: reason.slice(0, reasonMaxLength),
      cancelledAt: now,
      updatedAt: now,
    },
    where: { id: record.id },
  });
  await closeOpenRequests(client, {
    decidedById: actorBigIntId(input.actor),
    decisionReason: reason.slice(0, reasonMaxLength),
    interviewIds: [record.id],
    now,
    status: "cancelled",
  });
  await deleteReminderJobsForRound(client, application.slug, record.slug);

  const refreshed = await client.interviewRound.findUniqueOrThrow({
    select: roundSelect,
    where: { id: record.id },
  });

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

const loadStudentApplicationForInterview = async (
  client: InterviewTransactionClient,
  input: { actor: Actor; applicationId: string }
) => {
  const studentId = requireStudentActorId(input.actor);
  const record = await readApplicationFacts(client, input.applicationId);

  if (record.studentId !== studentId) {
    throw applicationNotFoundError("application");
  }

  return record;
};

const requireStudentInterviewableStatus = (status: DbApplicationStatus) => {
  if (
    status === "offer_accepted" ||
    status === "rejected" ||
    status === "withdrawn" ||
    status === "closed"
  ) {
    throw applicationConflictError("application_not_active");
  }
};

const findStudentRound = async (
  client: InterviewTransactionClient,
  input: {
    applicationId: bigint;
    interviewId?: string | null | undefined;
    now: Date;
  }
) => {
  if (
    input.interviewId !== undefined &&
    input.interviewId !== null &&
    input.interviewId.length > 0
  ) {
    const row = await client.interviewRound.findFirst({
      select: roundSelect,
      where: {
        ...slugOrIdWhere(input.interviewId),
        applicationId: input.applicationId,
      },
    });

    if (row === null) {
      throw applicationNotFoundError("interview");
    }

    const decoded = decodeRound(row);

    if (Result.isFailure(decoded)) {
      return decoded;
    }

    return Result.succeed(decoded.success);
  }

  const rows = await client.interviewRound.findMany({
    orderBy: [{ startsAt: "asc" }, { roundNumber: "asc" }],
    select: roundSelect,
    where: {
      applicationId: input.applicationId,
      cancelledAt: null,
      startsAt: { gte: input.now },
    },
  });

  const decodedRows = Result.all(rows.map((row) => decodeRound(row)));

  if (Result.isFailure(decodedRows)) {
    return Result.fail(decodedRows.failure);
  }

  const [upcoming] = decodedRows.success;

  if (upcoming !== undefined) {
    return Result.succeed(upcoming);
  }

  const latest = await client.interviewRound.findFirst({
    orderBy: [{ startsAt: "desc" }, { roundNumber: "desc" }],
    select: roundSelect,
    where: { applicationId: input.applicationId },
  });

  if (latest === null) {
    throw applicationConflictError("interview_not_scheduled");
  }

  const decodedLatest = decodeRound(latest);

  if (Result.isFailure(decodedLatest)) {
    return decodedLatest;
  }

  if (decodedLatest.success.cancelledAt !== null) {
    throw applicationConflictError("interview_cancelled");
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
  const record = await loadStudentApplicationForInterview(client, input);
  requireStudentInterviewableStatus(record.status);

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
    throw applicationConflictError("interview_cancelled");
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

  await client.interviewRound.update({
    data: { rsvpAt: input.now, updatedAt: input.now },
    where: { id: round.id },
  });

  const refreshed = await client.interviewRound.findUniqueOrThrow({
    select: roundSelect,
    where: { id: round.id },
  });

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
    throw applicationValidationError("reason_too_short");
  }

  if (reason.length > reasonMaxLength) {
    throw applicationValidationError("reason_too_long");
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
    throw applicationValidationError("interview_duration_invalid");
  }

  if (input.proposedStartsAt !== undefined && input.proposedStartsAt !== null) {
    requireFutureInterviewTime(input.proposedStartsAt, input.now);
  }

  return {
    proposedDurationMinutes: proposedDuration,
    proposedStartsAt: input.proposedStartsAt ?? null,
    reason: reason.slice(0, reasonMaxLength),
  };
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
  const draft = normalizedRescheduleRequestFor({
    now: input.now,
    proposedDurationMinutes: input.proposedDurationMinutes,
    proposedStartsAt: input.proposedStartsAt,
    reason: input.reason,
  });

  const record = await loadStudentApplicationForInterview(client, input);
  requireStudentInterviewableStatus(record.status);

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
    throw applicationConflictError("interview_cancelled");
  }

  if (
    round.rescheduleRequests.some((request) =>
      interviewRescheduleOpen(request.status)
    )
  ) {
    throw applicationConflictError("interview_reschedule_already_requested");
  }

  const studentId = requireStudentActorId(input.actor);
  const requestSlug = randomUUID();

  await client.interviewRescheduleRequest.create({
    data: {
      applicationId: record.id,
      interviewId: round.id,
      proposedDurationMinutes: draft.proposedDurationMinutes,
      proposedStartsAt: draft.proposedStartsAt,
      reason: draft.reason,
      requestedById: studentId,
      requestedByRole: "student",
      slug: requestSlug,
      status: "pending",
    },
    select: { id: true },
  });

  const requestRow = await client.interviewRescheduleRequest.findUniqueOrThrow({
    select: {
      alternativeDurationMinutes: true,
      alternativeStartsAt: true,
      applicationId: true,
      createdAt: true,
      decidedAt: true,
      decidedById: true,
      decisionReason: true,
      id: true,
      interviewId: true,
      proposedDurationMinutes: true,
      proposedStartsAt: true,
      reason: true,
      requestedById: true,
      requestedByRole: true,
      slug: true,
      status: true,
      updatedAt: true,
    },
    where: { slug: requestSlug },
  });

  const decodedRequest = decodeRowResult(
    rescheduleRequestRowSchema,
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

const loadRequestForDecision = async (
  client: InterviewTransactionClient,
  input: { actor: Actor; requestId: string; student: boolean }
) => {
  const request = await client.interviewRescheduleRequest.findFirst({
    select: {
      alternativeDurationMinutes: true,
      alternativeStartsAt: true,
      applicationId: true,
      createdAt: true,
      decidedAt: true,
      decidedById: true,
      decisionReason: true,
      id: true,
      interview: {
        select: {
          ...roundSelect,
          application: { select: applicationFactsSelect },
        },
      },
      interviewId: true,
      proposedDurationMinutes: true,
      proposedStartsAt: true,
      reason: true,
      requestedById: true,
      requestedByRole: true,
      slug: true,
      status: true,
      updatedAt: true,
    },
    where: slugOrIdWhere(input.requestId),
  });

  if (request === null) {
    throw applicationNotFoundError("interview_reschedule_request");
  }

  const application: ApplicationFactsRow = request.interview.application;

  if (input.student) {
    const studentId = requireStudentActorId(input.actor);

    if (application.studentId !== studentId) {
      throw applicationNotFoundError("interview_reschedule_request");
    }
  } else {
    const company = await resolveRepresentativeCompany(client, input.actor);

    if (application.posting.companyId !== company.id) {
      throw applicationNotFoundError("interview_reschedule_request");
    }

    if (!company.active) {
      requireRecruitmentUsable(application);
      throw applicationNotFoundError("interview_reschedule_request");
    }
  }

  const decodedRound = decodeRound(request.interview);

  if (Result.isFailure(decodedRound)) {
    return Result.fail(decodedRound.failure);
  }

  const decodedRequest = decodeRowResult(rescheduleRequestRowSchema, {
    alternativeDurationMinutes: request.alternativeDurationMinutes,
    alternativeStartsAt: request.alternativeStartsAt,
    applicationId: request.applicationId,
    createdAt: request.createdAt,
    decidedAt: request.decidedAt,
    decidedById: request.decidedById,
    decisionReason: request.decisionReason,
    id: request.id,
    interviewId: request.interviewId,
    proposedDurationMinutes: request.proposedDurationMinutes,
    proposedStartsAt: request.proposedStartsAt,
    reason: request.reason,
    requestedById: request.requestedById,
    requestedByRole: request.requestedByRole,
    slug: request.slug,
    status: request.status,
    updatedAt: request.updatedAt,
  });

  if (Result.isFailure(decodedRequest)) {
    return Result.fail(decodedRequest.failure);
  }

  return Result.succeed({
    application,
    request: decodedRequest.success,
    round: decodedRound.success,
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
    throw applicationValidationError("interview_time_invalid");
  }

  requireFutureInterviewTime(startsAt, input.now);

  const duration = requireInterviewDuration(
    input.approvedDurationMinutes ??
      input.request.proposedDurationMinutes ??
      input.request.alternativeDurationMinutes ??
      input.round.durationMinutes
  );

  return { duration, startsAt };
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
  const target = approvedTargetFor(input);
  const targetStartsAt = target.startsAt;
  const { duration } = target;
  const actorId = actorBigIntId(input.actor);

  await client.interviewRound.update({
    data: {
      durationMinutes: duration,
      rsvpAt: null,
      scheduleVersion: input.round.scheduleVersion + 1,
      startsAt: targetStartsAt,
      updatedAt: input.now,
    },
    where: { id: input.round.id },
  });
  await client.interviewRescheduleRequest.update({
    data: {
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
    },
    where: { id: input.request.id },
  });

  const refreshed = await client.interviewRound.findUniqueOrThrow({
    select: roundSelect,
    where: { id: input.round.id },
  });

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
    throw applicationValidationError("interview_alternative_time_invalid");
  }

  requireFutureInterviewTime(alternativeStartsAt, input.now);

  const duration = requireInterviewDuration(
    input.durationMinutes ??
      input.request.proposedDurationMinutes ??
      input.request.alternativeDurationMinutes ??
      input.round.durationMinutes
  );

  const actorId = actorBigIntId(input.actor);

  await client.interviewRescheduleRequest.update({
    data: {
      alternativeDurationMinutes: duration,
      alternativeStartsAt,
      decidedAt: input.now,
      decidedById: actorId,
      decisionReason: input.decisionReason,
      status: "alternative_proposed",
      updatedAt: input.now,
    },
    where: { id: input.request.id },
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
    throw applicationValidationError("reason_too_short");
  }

  const actorId = actorBigIntId(input.actor);

  await client.interviewRescheduleRequest.update({
    data: {
      decidedAt: input.now,
      decidedById: actorId,
      decisionReason: input.decisionReason,
      status: "declined",
      updatedAt: input.now,
    },
    where: { id: input.request.id },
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
  requireRecruitmentUsable(application);
  requireInterviewableStatus(application.status);

  if (round.cancelledAt !== null) {
    throw applicationConflictError("interview_cancelled");
  }

  if (request.status !== "pending") {
    throw applicationConflictError("interview_reschedule_not_pending");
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
  requireStudentInterviewableStatus(application.status);

  if (round.cancelledAt !== null) {
    throw applicationConflictError("interview_cancelled");
  }

  if (
    request.status !== "alternative_proposed" ||
    request.alternativeStartsAt === null
  ) {
    throw applicationConflictError(
      "interview_reschedule_alternative_unavailable"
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

  await client.interviewRescheduleRequest.update({
    data: {
      decidedAt: input.now,
      decidedById: actorId,
      decisionReason,
      status: "declined",
      updatedAt: input.now,
    },
    where: { id: request.id },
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

const attendanceOutcomeValue = (outcome: string) => {
  if (outcome === "completed" || outcome === "absent") {
    return outcome;
  }

  throw applicationValidationError("interview_attendance_outcome_invalid");
};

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
  const outcome = attendanceOutcomeValue(input.outcome);
  const loaded = await loadOwnedRepresentativeRound(client, input);

  if (Result.isFailure(loaded)) {
    return Result.fail(loaded.failure);
  }

  const { application, record } = loaded.success;

  if (record.cancelledAt !== null) {
    throw applicationConflictError("interview_cancelled");
  }

  if (record.attendanceOutcome !== null) {
    throw applicationConflictError("interview_attendance_already_recorded");
  }

  await client.interviewRound.update({
    data: {
      attendanceNote: trimmedOrNull(input.note, reasonMaxLength),
      attendanceOutcome: outcome,
      attendanceRecordedAt: input.now,
      attendanceRecordedById: actorBigIntId(input.actor),
      updatedAt: input.now,
    },
    where: { id: record.id },
  });

  const refreshed = await client.interviewRound.findUniqueOrThrow({
    select: roundSelect,
    where: { id: record.id },
  });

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

export const cancelFutureInterviewsWithClient = async (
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
) => {
  let applicationWhere: Prisma.ApplicationWhereInput = {};

  if (input.applicationIds !== undefined) {
    if (input.applicationIds.length === 0) {
      return {
        auditEvents: [],
        cancellations: [],
        cancelledCount: 0,
        remindersCancelled: 0,
      };
    }

    applicationWhere = {
      ...applicationWhere,
      id: { in: [...input.applicationIds] },
    };
  }

  if (input.postingId !== undefined) {
    applicationWhere = { ...applicationWhere, postingId: input.postingId };
  }

  if (input.studentId !== undefined) {
    applicationWhere = { ...applicationWhere, studentId: input.studentId };
  }

  if (input.companyId !== undefined) {
    applicationWhere = {
      ...applicationWhere,
      posting: { companyId: input.companyId },
    };
  }

  if (Object.keys(applicationWhere).length === 0) {
    return {
      auditEvents: [],
      cancellations: [],
      cancelledCount: 0,
      remindersCancelled: 0,
    };
  }

  const rows = await client.interviewRound.findMany({
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    select: {
      ...roundSelect,
      application: { select: applicationFactsSelect },
    },
    where: {
      application: applicationWhere,
      cancelledAt: null,
      startsAt: { gt: input.now },
    },
  });

  if (rows.length === 0) {
    return {
      auditEvents: [],
      cancellations: [],
      cancelledCount: 0,
      remindersCancelled: 0,
    };
  }

  const decoded = Result.all(rows.map((row) => decodeRound(row)));

  if (Result.isFailure(decoded)) {
    throw decoded.failure;
  }

  const roundIds = decoded.success.map((row) => row.id);

  await client.interviewRound.updateMany({
    data: {
      cancelKind: input.kind,
      cancelReason: input.reason.slice(0, reasonMaxLength),
      cancelledAt: input.now,
      updatedAt: input.now,
    },
    where: { cancelledAt: null, id: { in: roundIds } },
  });

  await closeOpenRequests(client, {
    decidedById: input.actorId === null ? null : toBigIntId(input.actorId),
    decisionReason: input.reason.slice(0, reasonMaxLength),
    interviewIds: roundIds,
    now: input.now,
    status: "cancelled",
  });

  const applicationSlugs = [
    ...new Set(
      rows.map((row) => {
        const application: ApplicationFactsRow = row.application;

        return application.slug;
      })
    ),
  ];

  const deletedReminders = await client.job.deleteMany({
    where: {
      OR: applicationSlugs.map((slug) => ({
        idempotencyKey: { startsWith: `interview-reminder:${slug}:` },
      })),
      status: { in: ["pending", "retry"] },
      subjectType: "application",
    },
  });

  const auditEvents: ApplicationAuditEvent[] = [];
  const cancellations: CancelledInterviewNotice[] = [];
  const applicationsByCompany = new Map<bigint, ApplicationFactsRow>();

  for (const row of rows) {
    const application: ApplicationFactsRow = row.application;
    applicationsByCompany.set(application.posting.companyId, application);
  }

  const recipientEntries = await Promise.all(
    [...applicationsByCompany.entries()].map(
      async ([companyId, application]) => {
        const recipients = await recipientsForRecord(client, application);

        return [companyId, recipients] as const;
      }
    )
  );

  const recipientsByCompany = new Map(recipientEntries);

  for (const [index, row] of rows.entries()) {
    const application: ApplicationFactsRow = row.application;
    const round = decoded.success[index];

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

  return {
    auditEvents,
    cancellations,
    cancelledCount: rows.length,
    remindersCancelled: deletedReminders.count,
  };
};
