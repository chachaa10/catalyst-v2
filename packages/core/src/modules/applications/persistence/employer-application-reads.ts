import { and, or } from "@catalyst-v2/db";
import type {
  ApplicationAttemptSummary,
  ApplicationDetail,
  StudentApplicationEvent,
} from "@core/modules/applications/domain/application";
import { employerAccessRevoked } from "@core/modules/applications/domain/application-policy";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { Result, Schema } from "effect";

import {
  attemptSummaryFor,
  applicationOutcomeOf,
  decodeApplicationRecordResult,
  timelineEventFor,
  toDetail,
} from "./application-row-mappers";
import type {
  ApplicationRecordInput,
  AuditWithActor,
} from "./application-row-mappers";
import {
  attemptSummaryRowSchema,
  auditWithActorSchema,
} from "./application-row-schemas";
import {
  interviewSummaryOf,
  loadInterviewRecordsForApplication,
  primaryInterviewSummaryFor,
  summariesWithWarnings,
} from "./interview-rounds";
import type { TransactionClient } from "./student-shared";

export interface AttemptContext {
  attemptNumber: number;
  previousAttempts: readonly ApplicationAttemptSummary[];
}

interface AttemptSource {
  posting?: { id: bigint } | null | undefined;
  postingId?: bigint | undefined;
  slug: string;
  studentId: bigint;
}

export const attemptContextFor = async (
  db: TransactionClient,
  record: AttemptSource
) => {
  const postingId = record.postingId ?? record.posting?.id;

  if (postingId === undefined) {
    return Result.succeed({
      attemptNumber: 1,
      previousAttempts: [],
    } satisfies AttemptContext);
  }

  const rows = await db.orm.public.Application.select(
    "appliedAt",
    "decidedAt",
    "id",
    "rejectionReason",
    "slug",
    "status",
    "withdrawalReason"
  )
    .where({ postingId, studentId: record.studentId })
    .orderBy([(x) => x.appliedAt.asc(), (x) => x.id.asc()])
    .all();

  const decoded = Result.all(
    rows.map((row) => decodeRowResult(attemptSummaryRowSchema, row))
  );

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const index = decoded.success.findIndex((row) => row.slug === record.slug);
  const position = index === -1 ? decoded.success.length : index;

  return Result.succeed({
    attemptNumber: position + 1,
    previousAttempts: decoded.success
      .slice(0, position)
      .map((row, rowIndex) => attemptSummaryFor(row, rowIndex + 1)),
  } satisfies AttemptContext);
};

const compareAuditOrder = (left: AuditWithActor, right: AuditWithActor) => {
  const time = left.createdAt.getTime() - right.createdAt.getTime();

  if (time !== 0) {
    return time;
  }

  if (left.id < right.id) {
    return -1;
  }

  return left.id > right.id ? 1 : 0;
};

const revokedEventKinds = new Set<StudentApplicationEvent["kind"]>([
  "closed",
  "expire",
  "reapply",
  "review",
  "withdraw",
]);

const brieferEvent = (event: StudentApplicationEvent, revoked: boolean) =>
  revoked
    ? ({
        ...event,
        detail: null,
      } satisfies StudentApplicationEvent)
    : event;

export const applicationTimelineFor = async (
  db: TransactionClient,
  record: ApplicationRecordInput
) => {
  const offerSlugs = record.offers.map((offer) => offer.slug);

  const audits = await db.orm.public.AuditLog.select(
    "action",
    "actorId",
    "actorRole",
    "createdAt",
    "entitySlug",
    "id",
    "newValues",
    "reason"
  )
    .include("actor", (actor) => actor.select("name"))
    .where((x) =>
      or(
        and(
          x.entityType.eq("application"),
          or(x.entitySlug.eq(record.slug), x.entityId.eq(record.id))
        ),
        ...(offerSlugs.length === 0
          ? []
          : [and(x.entityType.eq("offer"), x.entitySlug.in(offerSlugs))])
      )
    )
    .orderBy([(x) => x.createdAt.asc(), (x) => x.id.asc()])
    .all();

  const decoded = Result.all(
    audits.map((row) => Schema.decodeUnknownResult(auditWithActorSchema)(row))
  );

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const offersBySlug = new Map(
    record.offers.map(
      (offer) => [offer.slug, { expiresAt: offer.expiresAt }] as const
    )
  );

  const sorted = decoded.success.toSorted(compareAuditOrder);

  const mapped = Result.all(
    sorted.map((row) => timelineEventFor(row, offersBySlug))
  );

  if (Result.isFailure(mapped)) {
    return Result.fail(mapped.failure);
  }

  const revoked = employerAccessRevoked(applicationOutcomeOf(record.status));

  const events = mapped.success
    .filter((event): event is StudentApplicationEvent => event !== null)
    .filter((event) => !revoked || revokedEventKinds.has(event.kind))
    .map((event) => brieferEvent(event, revoked));

  return Result.succeed(events);
};

export const employerDetailFor = async (
  db: TransactionClient,
  record: ApplicationRecordInput,
  context?: {
    attemptNumber?: number | undefined;
    previousAttempts?: readonly ApplicationAttemptSummary[] | undefined;
  }
) => {
  const decoded = decodeApplicationRecordResult(record);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const application = decoded.success;

  const attemptContext =
    context?.attemptNumber === undefined
      ? await attemptContextFor(db, application)
      : Result.succeed({
          attemptNumber: context.attemptNumber,
          previousAttempts: context.previousAttempts ?? [],
        } satisfies AttemptContext);

  if (Result.isFailure(attemptContext)) {
    return Result.fail(attemptContext.failure);
  }

  const timeline = await applicationTimelineFor(db, application);

  if (Result.isFailure(timeline)) {
    return Result.fail(timeline.failure);
  }

  const interviewRecords = await loadInterviewRecordsForApplication(
    db,
    application.id
  );

  if (Result.isFailure(interviewRecords)) {
    return Result.fail(interviewRecords.failure);
  }

  const interviews = await summariesWithWarnings(db, {
    application: {
      id: application.id,
      posting: { companyId: application.posting.companyId },
      studentId: application.studentId,
    },
    records: interviewRecords.success,
  });

  const primaryRecord = primaryInterviewSummaryFor(
    interviewRecords.success,
    new Date()
  );

  const primary =
    primaryRecord === null
      ? null
      : (interviews.find(
          (summary) => summary.id === String(primaryRecord.id)
        ) ?? interviewSummaryOf(primaryRecord));

  return toDetail(application, {
    attemptNumber: attemptContext.success.attemptNumber,
    interview: primary,
    interviews,
    interviewWarnings: primary?.overlapWarnings ?? null,
    previousAttempts: attemptContext.success.previousAttempts,
    timeline: timeline.success,
  }) satisfies Result.Result<ApplicationDetail, RowDecodeError>;
};

export const employerDetailFromContext = (
  record: ApplicationRecordInput,
  attemptContext: AttemptContext,
  timeline: readonly StudentApplicationEvent[]
) =>
  toDetail(record, {
    attemptNumber: attemptContext.attemptNumber,
    previousAttempts: attemptContext.previousAttempts,
    timeline,
  });
