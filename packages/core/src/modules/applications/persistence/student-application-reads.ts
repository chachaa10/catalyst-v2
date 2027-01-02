import { and, or } from "@catalyst-v2/db";
import {
  applicationConflictError,
  applicationNotFoundError,
  applicationValidationError,
} from "@core/modules/applications/application/application-errors";
import type {
  ApplicationAttemptSummary,
  StudentApplicationPreview,
  StudentApplicationPreviewDocument,
  StudentApplicationStatusCounts,
  StudentApplicationTab,
  StudentApplyContext,
  StudentInterviewSummary,
  StudentOfferRow,
  StudentReapplyState,
} from "@core/modules/applications/domain/application";
import { requirementDocumentIdFor } from "@core/modules/applications/domain/application-checklist";
import {
  notApplicableReapplyStateFor,
  postingOpenProblemFor,
  reapplyAvailabilityOutcomeFor,
  reapplyEligibilityOutcomeFor,
} from "@core/modules/applications/domain/application-rules";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import { Result, Schema } from "effect";

import {
  attemptSummaryFor,
  buildInterviewSummary,
  snapshotDocumentIds,
  sortStudentOfferRows,
  studentApplicationDetailFor,
  toApplicationDocumentResponse,
  toOfferRow,
  toStudentApplicationListItem,
  toStudentApplyContext,
  toStudentOfferDetail,
} from "./application-row-mappers";
import type { AuditWithActor } from "./application-row-mappers";
import type {
  enrollmentRecordSchema,
  placementSummarySchema,
} from "./application-row-schemas";
import {
  applicationDocumentFileRowSchema,
  auditNewValuesRowSchema,
  auditWithActorSchema,
  studentApplicationDocumentRowSchema,
  studentApplicationRecordSchema,
  studentDocumentFileRowSchema,
  studentOfferRecordSchema,
  studentPostingRecordSchema,
  uploadAuditRowSchema,
} from "./application-row-schemas";
import { metadataOf, nestedRecord, stringField } from "./application-values";
import { attemptContextFor } from "./employer-application-reads";
import type { AttemptContext } from "./employer-application-reads";
import {
  interviewSummariesWithWarnings,
  interviewSummaryOf,
  loadInterviewRecordsForApplications,
  overlapWarningsForRounds,
  primaryInterviewSummaryFor,
} from "./interview-rounds";
import type {
  InterviewOverlapSubject,
  InterviewRoundRecord,
} from "./interview-rounds";
import {
  endorsementRequiredFor,
  loadStudentApplicationDraft,
} from "./student-application-drafts";
import { buildOfferPreview } from "./student-offer-actions";
import {
  activeEnrollmentFor,
  activeStudentApplicationStatuses,
  latestEnrollmentFor,
  ongoingApplicationStatuses,
  ongoingPlacementFor,
  slugOrIdWhere,
  studentApplicationFragment,
  studentOfferFragment,
  studentPostingFragment,
  terminalApplicationStatuses,
} from "./student-shared";
import type {
  StudentApplicationRecord,
  StudentOfferRecord,
  TransactionClient,
} from "./student-shared";

const studentIdOf = (actor: Actor) => {
  if (actor.role !== "student") {
    throw applicationNotFoundError("student_record_scope");
  }

  const studentId = toBigIntId(actor.userId);

  if (studentId === null) {
    throw applicationNotFoundError("student_record_scope");
  }

  return studentId;
};

const auditFragment = (client: TransactionClient) =>
  client.orm.public.AuditLog.fragment((audit) =>
    audit
      .select(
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
  );

const listUploadAuditTypes = async (
  client: TransactionClient,
  files: { id: bigint; slug: string }[]
) => {
  if (files.length === 0) {
    return Result.succeed(new Map<string, string>());
  }

  const fileIds = files.map((file) => file.id);
  const fileSlugs = files.map((file) => file.slug);

  const audits = await client.orm.public.AuditLog.select(
    "entityId",
    "entitySlug",
    "newValues"
  )
    .where({ action: "document.upload", entityType: "file" })
    .where((x) => or(x.entityId.in(fileIds), x.entitySlug.in(fileSlugs)))
    .orderBy([(x) => x.createdAt.asc(), (x) => x.id.asc()])
    .all();

  const byId = new Map(files.map((file) => [String(file.id), file.slug]));
  const types = new Map<string, string>();

  for (const auditInput of audits) {
    const decoded =
      Schema.decodeUnknownResult(uploadAuditRowSchema)(auditInput);

    if (Result.isFailure(decoded)) {
      return Result.fail(decoded.failure);
    }

    const audit = decoded.success;

    const slug =
      audit.entitySlug ??
      (audit.entityId === null
        ? null
        : (byId.get(String(audit.entityId)) ?? null));

    const type = stringField(metadataOf(audit.newValues), "type");

    if (slug !== null && type !== null) {
      types.set(slug, type);
    }
  }

  return Result.succeed(types);
};

export const loadStudentDocuments = async (
  client: TransactionClient,
  actor: Actor
) => {
  const studentId = studentIdOf(actor);

  const profile = await client.orm.public.StudentProfile.select("resumeFileId")
    .where({ userId: studentId })
    .first();

  const fileRows = await client.orm.public.File.select(
    "createdAt",
    "id",
    "originalFilename",
    "scanStatus",
    "sizeBytes",
    "slug",
    "uploadedById"
  )
    .where({ uploadedById: studentId })
    .orderBy((x) => x.createdAt.desc())
    .all();

  const decodedFiles = Result.all(
    fileRows.map((row) => decodeRowResult(studentDocumentFileRowSchema, row))
  );

  if (Result.isFailure(decodedFiles)) {
    return Result.fail(decodedFiles.failure);
  }

  const files = decodedFiles.success;

  const decodedTypes = await listUploadAuditTypes(client, files);

  if (Result.isFailure(decodedTypes)) {
    return Result.fail(decodedTypes.failure);
  }

  const types = decodedTypes.success;
  const usable = files.filter((file) => file.scanStatus !== "infected");
  const profileResumeId = profile?.resumeFileId ?? null;

  const refOf = (
    file: (typeof usable)[number],
    type: "endorsement_letter" | "other" | "resume"
  ) => ({
    fileName: file.originalFilename,
    id: file.slug,
    isProfileResume:
      type === "resume" &&
      profileResumeId !== null &&
      file.id === profileResumeId,
    sizeBytes: Number(file.sizeBytes),
    type,
    uploadedAt: file.createdAt.toISOString(),
  });

  const resumes = usable
    .filter(
      (file) =>
        (profileResumeId !== null && file.id === profileResumeId) ||
        types.get(file.slug) === "resume"
    )
    .map((file) => refOf(file, "resume"))
    .toSorted((left, right) => {
      if (left.isProfileResume !== right.isProfileResume) {
        return left.isProfileResume ? -1 : 1;
      }

      return right.uploadedAt.localeCompare(left.uploadedAt);
    });

  const endorsements = usable
    .filter((file) => types.get(file.slug) === "endorsement_letter")
    .map((file) => refOf(file, "endorsement_letter"));

  const others = usable
    .filter((file) => types.get(file.slug) === "other")
    .map((file) => refOf(file, "other"))
    .toSorted((left, right) => right.uploadedAt.localeCompare(left.uploadedAt));

  return Result.succeed({ endorsements, others, resumes });
};

type EnrollmentFacts = Schema.Schema.Type<typeof enrollmentRecordSchema> | null;

type PlacementFacts = Schema.Schema.Type<typeof placementSummarySchema> | null;

const reapplyStatesFor = async (
  client: TransactionClient,
  input: {
    enrollment: EnrollmentFacts;
    now: Date;
    placement: PlacementFacts;
    records: readonly StudentApplicationRecord[];
    studentId: bigint;
  }
) => {
  const states = new Map<string, StudentReapplyState>();
  const needsAvailability: StudentApplicationRecord[] = [];

  for (const record of input.records) {
    const outcome = reapplyEligibilityOutcomeFor({
      enrollment: input.enrollment,
      now: input.now,
      ongoingPlacement: input.placement !== null,
      posting: record.posting,
      recordStatus: record.status,
    });

    if (outcome.kind === "not_applicable") {
      states.set(String(record.id), notApplicableReapplyStateFor());
    } else if (outcome.kind === "denied") {
      states.set(String(record.id), {
        allowed: false,
        href: null,
        label: "Reapply",
        reason: outcome.reason,
      });
    } else {
      needsAvailability.push(record);
    }
  }

  if (needsAvailability.length === 0) {
    return states;
  }

  const postingIds = [
    ...new Set(needsAvailability.map((record) => record.posting.id)),
  ];

  const existing = await client.orm.public.Application.select("postingId")
    .where({ studentId: input.studentId })
    .where((x) => x.postingId.in(postingIds))
    .where((x) => x.status.in([...ongoingApplicationStatuses]))
    .all();

  const existingPostingIds = new Set(
    existing.map((row) => String(row.postingId))
  );

  for (const record of needsAvailability) {
    states.set(
      String(record.id),
      reapplyAvailabilityOutcomeFor({
        existingApplication: existingPostingIds.has(String(record.posting.id)),
        postingSlug: record.posting.slug,
      })
    );
  }

  return states;
};

const toListBase = (
  record: StudentApplicationRecord,
  interviews: Map<
    string,
    {
      interviews: StudentInterviewSummary[];
      primary: StudentInterviewSummary | null;
    }
  >,
  input: {
    attemptNumber: number;
    now: Date;
    previousAttempts: readonly ApplicationAttemptSummary[];
    reapply: StudentReapplyState;
  }
) => {
  const interview = interviews.get(record.slug)?.primary ?? null;

  const postingVisible =
    postingOpenProblemFor({ now: input.now, posting: record.posting }) === null;

  return toStudentApplicationListItem({
    attemptNumber: input.attemptNumber,
    interview,
    postingVisible,
    previousAttempts: input.previousAttempts,
    reapply: input.reapply,
    record,
  });
};

const compareStudentAttempts = (
  left: StudentApplicationRecord,
  right: StudentApplicationRecord
) => {
  const time = left.appliedAt.getTime() - right.appliedAt.getTime();

  if (time !== 0) {
    return time;
  }

  if (left.id < right.id) {
    return -1;
  }

  return left.id > right.id ? 1 : 0;
};

const attemptContextsFor = (records: readonly StudentApplicationRecord[]) => {
  const byPosting = new Map<string, StudentApplicationRecord[]>();

  for (const record of records) {
    const key = String(record.postingId);
    const list = byPosting.get(key) ?? [];

    list.push(record);
    byPosting.set(key, list);
  }

  const contexts = new Map<string, AttemptContext>();

  for (const list of byPosting.values()) {
    const sorted = list.toSorted(compareStudentAttempts);

    for (const [index, record] of sorted.entries()) {
      contexts.set(record.slug, {
        attemptNumber: index + 1,
        previousAttempts: sorted
          .slice(0, index)
          .map((row, rowIndex) => attemptSummaryFor(row, rowIndex + 1)),
      } satisfies AttemptContext);
    }
  }

  return contexts;
};

interface InterviewListData {
  interviews: StudentInterviewSummary[];
  primary: StudentInterviewSummary | null;
}

const interviewListDataFor = (
  rounds: readonly InterviewRoundRecord[],
  warningsByRoundId: Parameters<typeof interviewSummariesWithWarnings>[1],
  now: Date
) => {
  const interviews = interviewSummariesWithWarnings(rounds, warningsByRoundId);
  const primaryRecord = primaryInterviewSummaryFor(rounds, now);

  const primary =
    primaryRecord === null
      ? null
      : (interviews.find(
          (summary) => summary.id === String(primaryRecord.id)
        ) ?? interviewSummaryOf(primaryRecord));

  return { interviews, primary } satisfies InterviewListData;
};

const fallbackInterviewDataFor = async (
  client: TransactionClient,
  missingSlugs: readonly string[]
) => {
  const rowInputs = await client.orm.public.AuditLog.with(auditFragment(client))
    .where((x) =>
      x.action.in([
        "application.interview",
        "application.interview_cancel",
        "application.interview_confirm",
        "application.interview_reschedule_request",
      ])
    )
    .where((x) => x.entitySlug.in([...missingSlugs]))
    .where({ entityType: "application" })
    .orderBy([(x) => x.createdAt.asc(), (x) => x.id.asc()])
    .all();

  const decodedRows = Result.all(
    rowInputs.map((row) =>
      Schema.decodeUnknownResult(auditWithActorSchema)(row)
    )
  );

  if (Result.isFailure(decodedRows)) {
    return Result.fail(decodedRows.failure);
  }

  const grouped = new Map<string, AuditWithActor[]>();

  for (const row of decodedRows.success) {
    if (row.entitySlug === null) {
      continue;
    }

    const list = grouped.get(row.entitySlug) ?? [];

    list.push(row);
    grouped.set(row.entitySlug, list);
  }

  return Result.all(
    missingSlugs.map((slug) => {
      const summaryResult = buildInterviewSummary(grouped.get(slug) ?? []);

      if (Result.isFailure(summaryResult)) {
        return Result.fail(summaryResult.failure);
      }

      const data: InterviewListData = {
        interviews:
          summaryResult.success === null ? [] : [summaryResult.success],
        primary: summaryResult.success,
      };

      return Result.succeed([slug, data] as const);
    })
  );
};

const interviewsForRecords = async (
  client: TransactionClient,
  records: readonly StudentApplicationRecord[],
  now: Date
) => {
  const filtered = records.filter((record) => record.slug.length > 0);
  const result = new Map<string, InterviewListData>();

  if (filtered.length === 0) {
    return Result.succeed(result);
  }

  const loaded = await loadInterviewRecordsForApplications(
    client,
    filtered.map((record) => record.id)
  );

  if (Result.isFailure(loaded)) {
    return Result.fail(loaded.failure);
  }

  const subjects: InterviewOverlapSubject[] = [];

  for (const record of filtered) {
    const rounds = loaded.success.get(String(record.id)) ?? [];

    for (const round of rounds) {
      if (round.cancelledAt !== null) {
        continue;
      }

      subjects.push({
        companyId: record.posting.companyId,
        durationMinutes: round.durationMinutes,
        roundId: round.id,
        startsAt: round.startsAt,
        studentId: record.studentId,
      });
    }
  }

  const warnings = await overlapWarningsForRounds(client, subjects);

  const missingSlugs: string[] = [];

  for (const record of filtered) {
    const rounds = loaded.success.get(String(record.id)) ?? [];

    if (rounds.length === 0) {
      missingSlugs.push(record.slug);
    } else {
      result.set(record.slug, interviewListDataFor(rounds, warnings, now));
    }
  }

  if (missingSlugs.length === 0) {
    return Result.succeed(result);
  }

  const fallback = await fallbackInterviewDataFor(client, missingSlugs);

  if (Result.isFailure(fallback)) {
    return Result.fail(fallback.failure);
  }

  for (const [slug, data] of fallback.success) {
    result.set(slug, data);
  }

  return Result.succeed(result);
};

const studentApplicationHasInterview = (client: TransactionClient) =>
  client.raw.sql`(
    EXISTS (
      SELECT 1
      FROM "public"."interview_rounds" AS "ir"
      WHERE "ir"."application_id" = "a"."id"
    )
    OR COALESCE((
      SELECT ("al"."new_values" ->> 'scheduledAt') IS NOT NULL
      FROM "public"."audit_logs" AS "al"
      WHERE "al"."entity_type" = 'application'
        AND "al"."entity_slug" = "a"."slug"
        AND "al"."action" = 'application.interview'
      ORDER BY "al"."created_at" DESC, "al"."id" DESC
      LIMIT 1
    ), false)
  )`.returns("pg/bool@1");

const studentApplicationCountsFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const hasInterview = studentApplicationHasInterview(client);

  const rows = await client.query(
    client.raw.sql`
      SELECT
        COUNT(*)::int AS "all",
        COUNT(*) FILTER (WHERE "a"."status" IN (
          'submitted'::"ApplicationStatus",
          'under_review'::"ApplicationStatus",
          'shortlisted'::"ApplicationStatus",
          'offered'::"ApplicationStatus",
          'offer_declined'::"ApplicationStatus",
          'expired'::"ApplicationStatus"
        ))::int AS "active",
        COUNT(*) FILTER (WHERE "a"."status" IN (
          'offer_accepted'::"ApplicationStatus",
          'rejected'::"ApplicationStatus",
          'withdrawn'::"ApplicationStatus",
          'closed'::"ApplicationStatus"
        ))::int AS "history",
        COUNT(*) FILTER (WHERE ${hasInterview})::int AS "interviews",
        COUNT(*) FILTER (WHERE EXISTS (
          SELECT 1
          FROM "public"."offers" AS "o"
          WHERE "o"."application_id" = "a"."id"
            AND "o"."status" = 'pending'::"OfferStatus"
        ))::int AS "offers"
      FROM "public"."applications" AS "a"
      WHERE "a"."student_id" = ${studentId}
    `
      .returnsRow({
        active: "pg/int4@1",
        all: "pg/int4@1",
        history: "pg/int4@1",
        interviews: "pg/int4@1",
        offers: "pg/int4@1",
      })
      .build()
  );

  const counts: StudentApplicationStatusCounts = rows[0] ?? {
    active: 0,
    all: 0,
    history: 0,
    interviews: 0,
    offers: 0,
  };

  return counts;
};

const studentApplicationItemsFor = async (
  client: TransactionClient,
  input: {
    now: Date;
    records: readonly StudentApplicationRecord[];
    studentId: bigint;
  }
) => {
  const [decodedEnrollment, decodedPlacement, decodedInterviews] =
    await Promise.all([
      activeEnrollmentFor(client, input.studentId),
      ongoingPlacementFor(client, input.studentId),
      interviewsForRecords(client, input.records, input.now),
    ]);

  if (Result.isFailure(decodedEnrollment)) {
    return Result.fail(decodedEnrollment.failure);
  }

  if (Result.isFailure(decodedPlacement)) {
    return Result.fail(decodedPlacement.failure);
  }

  if (Result.isFailure(decodedInterviews)) {
    return Result.fail(decodedInterviews.failure);
  }

  const enrollment = decodedEnrollment.success;
  const placement = decodedPlacement.success;
  const interviews = decodedInterviews.success;
  const contexts = attemptContextsFor(input.records);

  const reapplyStates = await reapplyStatesFor(client, {
    enrollment,
    now: input.now,
    placement,
    records: input.records,
    studentId: input.studentId,
  });

  const bases = input.records.map((record) => {
    const context = contexts.get(record.slug) ?? {
      attemptNumber: 1,
      previousAttempts: [],
    };

    return toListBase(record, interviews, {
      attemptNumber: context.attemptNumber,
      now: input.now,
      previousAttempts: context.previousAttempts,
      reapply:
        reapplyStates.get(String(record.id)) ?? notApplicableReapplyStateFor(),
    });
  });

  return Result.all(bases);
};

const interviewPageInputsFor = async (
  client: TransactionClient,
  input: { offset: number; size: number; studentId: bigint }
) => {
  const hasInterview = studentApplicationHasInterview(client);

  const idRows = await client.query(
    client.raw.sql`
      SELECT "a"."id" AS "id"
      FROM "public"."applications" AS "a"
      WHERE "a"."student_id" = ${input.studentId}
        AND ${hasInterview}
      ORDER BY "a"."applied_at" DESC, "a"."id" DESC
      LIMIT ${input.size}
      OFFSET ${input.offset}
    `
      .returnsRow({ id: "pg/int8@1" })
      .build()
  );

  if (idRows.length === 0) {
    return [];
  }

  const ids = idRows.map((row) => row.id);

  const rows = await client.orm.public.Application.with(
    studentApplicationFragment(client)
  )
    .where((x) => x.id.in(ids))
    .all();

  const byId = new Map(rows.map((row) => [String(row.id), row]));

  return idRows.flatMap((row) => {
    const matched = byId.get(String(row.id));

    return matched === undefined ? [] : [matched];
  });
};

export const loadStudentApplicationList = async (
  client: TransactionClient,
  actor: Actor
) => {
  const studentId = studentIdOf(actor);
  const now = new Date();

  const recordInputs = await client.orm.public.Application.with(
    studentApplicationFragment(client)
  )
    .where({ studentId })
    .orderBy((x) => x.appliedAt.desc())
    .all();

  const decodedRecords = Result.all(
    recordInputs.map((row) =>
      Schema.decodeUnknownResult(studentApplicationRecordSchema)(row)
    )
  );

  if (Result.isFailure(decodedRecords)) {
    return Result.fail(decodedRecords.failure);
  }

  return await studentApplicationItemsFor(client, {
    now,
    records: decodedRecords.success,
    studentId,
  });
};

export const loadStudentApplicationsPage = async (
  client: TransactionClient,
  input: {
    actor: Actor;
    page: number;
    size: number;
    tab: StudentApplicationTab;
  }
) => {
  const studentId = studentIdOf(input.actor);
  const now = new Date();
  const counts = await studentApplicationCountsFor(client, studentId);

  if (input.tab === "drafts") {
    return Result.succeed({
      counts,
      items: [],
      page: 1,
      pageCount: 1,
      size: input.size,
      total: 0,
    });
  }

  const size = Math.max(1, Math.trunc(input.size));
  const total = counts[input.tab];
  const pageCount = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, Math.trunc(input.page)), pageCount);
  const offset = (page - 1) * size;

  let recordInputs: readonly unknown[];

  if (input.tab === "interviews") {
    recordInputs = await interviewPageInputsFor(client, {
      offset,
      size,
      studentId,
    });
  } else {
    const baseQuery = client.orm.public.Application.with(
      studentApplicationFragment(client)
    ).where({ studentId });

    const filteredQuery = baseQuery.with((q) => {
      if (input.tab === "active") {
        return q.where((x) =>
          x.status.in([...activeStudentApplicationStatuses])
        );
      }

      if (input.tab === "history") {
        return q.where((x) => x.status.in([...terminalApplicationStatuses]));
      }

      if (input.tab === "offers") {
        return q.where((x) =>
          x.offers.some((offer) => offer.status.eq("pending"))
        );
      }

      return q;
    });

    recordInputs = await filteredQuery
      .orderBy([(x) => x.appliedAt.desc(), (x) => x.id.desc()])
      .offset(offset)
      .limit(size)
      .all();
  }

  const decodedRecords = Result.all(
    recordInputs.map((row) =>
      Schema.decodeUnknownResult(studentApplicationRecordSchema)(row)
    )
  );

  if (Result.isFailure(decodedRecords)) {
    return Result.fail(decodedRecords.failure);
  }

  const items = await studentApplicationItemsFor(client, {
    now,
    records: decodedRecords.success,
    studentId,
  });

  if (Result.isFailure(items)) {
    return Result.fail(items.failure);
  }

  return Result.succeed({
    counts,
    items: items.success,
    page,
    pageCount,
    size,
    total,
  });
};

export const loadStudentApplicationDetail = async (
  client: TransactionClient,
  actor: Actor,
  applicationId: string
) => {
  const studentId = studentIdOf(actor);
  const now = new Date();

  const recordInput = await client.orm.public.Application.with(
    studentApplicationFragment(client)
  )
    .where(slugOrIdWhere(applicationId))
    .where({ studentId })
    .first();

  if (recordInput === null) {
    throw applicationNotFoundError("application");
  }

  const decodedRecord = Schema.decodeUnknownResult(
    studentApplicationRecordSchema
  )(recordInput);

  if (Result.isFailure(decodedRecord)) {
    return Result.fail(decodedRecord.failure);
  }

  const record = decodedRecord.success;
  const offerSlugs = record.offers.map((offer) => offer.slug);

  const [
    decodedEnrollment,
    decodedPlacement,
    applicationAuditInputs,
    offerAuditInputs,
  ] = await Promise.all([
    activeEnrollmentFor(client, studentId),
    ongoingPlacementFor(client, studentId),
    client.orm.public.AuditLog.with(auditFragment(client))
      .where((x) =>
        and(
          x.entityType.eq("application"),
          or(x.entitySlug.eq(record.slug), x.entityId.eq(record.id))
        )
      )
      .orderBy([(x) => x.createdAt.asc(), (x) => x.id.asc()])
      .all(),
    offerSlugs.length === 0
      ? Promise.resolve([])
      : client.orm.public.AuditLog.with(auditFragment(client))
          .where({ entityType: "offer" })
          .where((x) => x.entitySlug.in(offerSlugs))
          .orderBy([(x) => x.createdAt.asc(), (x) => x.id.asc()])
          .all(),
  ]);

  if (Result.isFailure(decodedEnrollment)) {
    return Result.fail(decodedEnrollment.failure);
  }

  if (Result.isFailure(decodedPlacement)) {
    return Result.fail(decodedPlacement.failure);
  }

  const enrollment = decodedEnrollment.success;
  const placement = decodedPlacement.success;

  const decodedApplicationAudits = Result.all(
    applicationAuditInputs.map((row) =>
      Schema.decodeUnknownResult(auditWithActorSchema)(row)
    )
  );

  if (Result.isFailure(decodedApplicationAudits)) {
    return Result.fail(decodedApplicationAudits.failure);
  }

  const decodedOfferAudits = Result.all(
    offerAuditInputs.map((row) =>
      Schema.decodeUnknownResult(auditWithActorSchema)(row)
    )
  );

  if (Result.isFailure(decodedOfferAudits)) {
    return Result.fail(decodedOfferAudits.failure);
  }

  const applicationAudits = decodedApplicationAudits.success;
  const offerAudits = decodedOfferAudits.success;

  const decodedInterview = await interviewsForRecords(client, [record], now);

  if (Result.isFailure(decodedInterview)) {
    return Result.fail(decodedInterview.failure);
  }

  const interviewData = decodedInterview.success.get(record.slug) ?? {
    interviews: [],
    primary: null,
  };

  const attemptContext = await attemptContextFor(client, record);

  if (Result.isFailure(attemptContext)) {
    return Result.fail(attemptContext.failure);
  }

  const reapplyStates = await reapplyStatesFor(client, {
    enrollment,
    now,
    placement,
    records: [record],
    studentId,
  });

  const decodedBase = toListBase(
    record,
    new Map([[record.slug, interviewData]]),
    {
      attemptNumber: attemptContext.success.attemptNumber,
      now,
      previousAttempts: attemptContext.success.previousAttempts,
      reapply:
        reapplyStates.get(String(record.id)) ?? notApplicableReapplyStateFor(),
    }
  );

  if (Result.isFailure(decodedBase)) {
    return Result.fail(decodedBase.failure);
  }

  const base = decodedBase.success;

  const postingVisible =
    postingOpenProblemFor({ now, posting: record.posting }) === null;

  return studentApplicationDetailFor({
    applicationAudits,
    base,
    interview: interviewData.primary,
    interviews: interviewData.interviews,
    offerAudits,
    postingVisible,
    record,
  });
};

export const loadStudentApplyContext = async (
  client: TransactionClient,
  actor: Actor,
  postingId: string
) => {
  const studentId = studentIdOf(actor);
  const now = new Date();

  const postingInput = await client.orm.public.Posting.with(
    studentPostingFragment(client)
  )
    .where(slugOrIdWhere(postingId))
    .first();

  const decodedPosting =
    postingInput === null
      ? Result.succeed(null)
      : Schema.decodeUnknownResult(studentPostingRecordSchema)(postingInput);

  if (Result.isFailure(decodedPosting)) {
    return Result.fail(decodedPosting.failure);
  }

  const posting = decodedPosting.success;

  if (posting === null || postingOpenProblemFor({ now, posting }) !== null) {
    throw applicationNotFoundError("posting");
  }

  const [
    user,
    profile,
    decodedActiveEnrollment,
    decodedLatestEnrollment,
    skillRows,
    decodedPlacement,
    existingApplication,
    priorAttempt,
    decodedDocuments,
    decodedDraft,
    endorsementRequired,
  ] = await Promise.all([
    client.orm.public.User.select("email", "name", "phoneNumber")
      .where({ id: studentId })
      .first(),
    client.orm.public.StudentProfile.select("studentId")
      .where({ userId: studentId })
      .first(),
    activeEnrollmentFor(client, studentId),
    latestEnrollmentFor(client, studentId),
    client.orm.public.StudentSkill.select("skillId")
      .include("skill", (skill) => skill.select("name", "slug"))
      .where((x) => x.skill.some((skill) => skill.archivedAt.isNull()))
      .where({ studentId })
      .all(),
    ongoingPlacementFor(client, studentId),
    client.orm.public.Application.select("slug")
      .where({ postingId: posting.id, studentId })
      .where((x) => x.status.in([...ongoingApplicationStatuses]))
      .orderBy((x) => x.appliedAt.desc())
      .first(),
    client.orm.public.Application.select("slug", "status")
      .where({ postingId: posting.id, studentId })
      .where((x) => x.status.in(["rejected", "withdrawn"]))
      .orderBy((x) => x.appliedAt.desc())
      .first(),
    loadStudentDocuments(client, actor),
    loadStudentApplicationDraft(client, {
      postingId: String(posting.id),
      studentId,
    }),
    endorsementRequiredFor(client),
  ]);

  if (Result.isFailure(decodedActiveEnrollment)) {
    return Result.fail(decodedActiveEnrollment.failure);
  }

  if (Result.isFailure(decodedLatestEnrollment)) {
    return Result.fail(decodedLatestEnrollment.failure);
  }

  if (Result.isFailure(decodedPlacement)) {
    return Result.fail(decodedPlacement.failure);
  }

  if (Result.isFailure(decodedDocuments)) {
    return Result.fail(decodedDocuments.failure);
  }

  if (Result.isFailure(decodedDraft)) {
    return Result.fail(decodedDraft.failure);
  }

  const activeEnrollment = decodedActiveEnrollment.success;
  const latestEnrollment = decodedLatestEnrollment.success;
  const placement = decodedPlacement.success;
  const documents = decodedDocuments.success;

  return toStudentApplyContext({
    activeEnrollment,
    documents,
    draft: decodedDraft.success,
    endorsementRequired,
    existingApplication,
    latestEnrollment,
    now,
    placement,
    posting,
    priorAttempt,
    profile,
    skillRows: skillRows.flatMap((row) =>
      row.skill === null
        ? []
        : [
            {
              skill: {
                name: String(row.skill.name),
                slug: String(row.skill.slug),
              },
            },
          ]
    ),
    user,
  });
};

interface PreviewInput {
  branchId?: string | null | undefined;
  coverNote?: string | null | undefined;
  endorsementDocumentId?: string | null | undefined;
  postingId: string;
  requirementFiles?: Readonly<Record<string, string>> | undefined;
  resumeDocumentId?: string | null | undefined;
}

const previewSelectionFor = (
  input: PreviewInput,
  context: StudentApplyContext
) => ({
  endorsementDocumentId:
    input.endorsementDocumentId === undefined
      ? context.draft?.endorsementDocumentId
      : input.endorsementDocumentId,
  requirementFiles: input.requirementFiles ?? context.draft?.requirementFiles,
  resumeDocumentId:
    input.resumeDocumentId === undefined
      ? (context.draft?.resumeDocumentId ?? context.defaultResumeId)
      : input.resumeDocumentId,
});

const previewDocumentOptionsFor = (
  context: StudentApplyContext,
  requirement: StudentApplyContext["checklist"][number]
) => {
  if (requirement.kind === "resume") {
    return context.documents.resumes;
  }

  if (requirement.kind === "endorsement_letter") {
    return context.documents.endorsements;
  }

  return context.documents.others;
};

const previewDocumentsFor = (
  context: StudentApplyContext,
  selection: ReturnType<typeof previewSelectionFor>
) =>
  context.checklist.map((requirement) => {
    const documentId = requirementDocumentIdFor(requirement, selection);

    const document =
      documentId === null
        ? null
        : (previewDocumentOptionsFor(context, requirement).find(
            (item) => item.id === documentId
          ) ?? null);

    return {
      document,
      requirement,
      satisfied: document !== null,
    } satisfies StudentApplicationPreviewDocument;
  });

const previewTermsFor = (
  context: StudentApplyContext,
  branch: StudentApplyContext["branches"][number] | null
) =>
  ({
    allowanceCategory: context.posting.allowanceCategory,
    allowanceCentavos: context.posting.allowanceCentavos,
    allowanceContext: context.posting.allowanceContext,
    applicationRequirements: context.posting.applicationRequirements,
    branchId: branch?.id ?? null,
    branchName: branch?.address ?? null,
    companyName: context.posting.companyName,
    companySlug: context.posting.companySlug,
    deadline: context.posting.deadline,
    description: context.posting.description,
    eligibleAllPrograms: context.posting.eligibleAllPrograms,
    expectedStartDate: context.posting.expectedStartDate,
    location: branch?.address ?? context.posting.location,
    programLabel: context.posting.programLabel,
    qualifications: context.posting.qualifications,
    responsibilities: context.posting.responsibilities,
    schedule: context.posting.schedule,
    title: context.posting.title,
    workArrangement: context.posting.workArrangement,
  }) satisfies StudentApplicationPreview["terms"];

export const loadStudentApplicationPreview = async (
  client: TransactionClient,
  actor: Actor,
  input: PreviewInput
) => {
  const contextResult = await loadStudentApplyContext(
    client,
    actor,
    input.postingId
  );

  if (Result.isFailure(contextResult)) {
    return Result.fail(contextResult.failure);
  }

  const context = contextResult.success;

  const branchId =
    input.branchId === undefined
      ? (context.draft?.branchId ?? null)
      : input.branchId;

  const branch = context.posting.branchBased
    ? (context.branches.find((item) => item.id === branchId) ?? null)
    : null;

  const selection = previewSelectionFor(input, context);
  const documents = previewDocumentsFor(context, selection);

  const branchReady =
    !context.posting.branchBased || (branch !== null && branch.accepting);

  const ready =
    context.blocked.length === 0 &&
    branchReady &&
    documents.every((item) => item.satisfied);

  const coverNote = (
    input.coverNote === undefined
      ? (context.draft?.coverNote ?? "")
      : (input.coverNote ?? "")
  ).trim();

  return Result.succeed({
    applicant: context.applicant,
    blocked: context.blocked,
    branch,
    branches: context.branches,
    checklist: context.checklist,
    contacts: {
      email: context.applicant.email,
      phone: context.applicant.phone,
    },
    coverNote,
    documents,
    posting: context.posting,
    ready,
    recipient: context.recipient,
    terms: previewTermsFor(context, branch),
  } satisfies StudentApplicationPreview);
};

export const loadStudentApplicationDocument = async (
  client: TransactionClient,
  actor: Actor,
  input: { applicationId: string; documentId: string }
) => {
  const studentId = studentIdOf(actor);

  const recordInput = await client.orm.public.Application.select(
    "documentsSnapshot",
    "id",
    "slug",
    "studentId"
  )
    .include("resumeFile", (file) => file.select("slug"))
    .where(slugOrIdWhere(input.applicationId))
    .where({ studentId })
    .first();

  if (recordInput === null) {
    throw applicationNotFoundError("document");
  }

  const decodedRecord = Schema.decodeUnknownResult(
    studentApplicationDocumentRowSchema
  )(recordInput);

  if (Result.isFailure(decodedRecord)) {
    return Result.fail(decodedRecord.failure);
  }

  const record = decodedRecord.success;

  const submitRowInput = await client.orm.public.AuditLog.select("newValues")
    .where({
      action: "application.submit",
      entitySlug: record.slug,
      entityType: "application",
    })
    .orderBy([(x) => x.createdAt.desc(), (x) => x.id.desc()])
    .first();

  const decodedSubmitRow =
    submitRowInput === null
      ? Result.succeed(null)
      : Schema.decodeUnknownResult(auditNewValuesRowSchema)(submitRowInput);

  if (Result.isFailure(decodedSubmitRow)) {
    return Result.fail(decodedSubmitRow.failure);
  }

  const submitRow = decodedSubmitRow.success;

  const docs = nestedRecord(metadataOf(submitRow?.newValues), "documents");
  const allowed = snapshotDocumentIds(record.documentsSnapshot);

  if (record.resumeFile !== null) {
    allowed.add(record.resumeFile.slug);
  }

  for (const value of [
    nestedRecord(docs, "resume"),
    nestedRecord(docs, "endorsement"),
  ]) {
    const slug = stringField(value, "slug") ?? stringField(value, "id");

    if (slug !== null) {
      allowed.add(slug);
    }
  }

  if (!allowed.has(input.documentId)) {
    throw applicationNotFoundError("document");
  }

  const fileInput = await client.orm.public.File.select(
    "mimeType",
    "originalFilename",
    "scanStatus",
    "storageKey"
  )
    .where({ slug: input.documentId })
    .first();

  if (fileInput === null) {
    throw applicationNotFoundError("document");
  }

  const decodedFile = decodeRowResult(
    applicationDocumentFileRowSchema,
    fileInput
  );

  if (Result.isFailure(decodedFile)) {
    return Result.fail(decodedFile.failure);
  }

  const file = decodedFile.success;

  if (file.scanStatus === "infected") {
    throw applicationConflictError("file_not_ready_for_download");
  }

  return Result.succeed(toApplicationDocumentResponse(file));
};

export const loadStudentOffers = async (
  client: TransactionClient,
  actor: Actor
) => {
  const studentId = studentIdOf(actor);

  const offerInputs = await client.orm.public.Offer.with(
    studentOfferFragment(client)
  )
    .where((x) =>
      x.application.some((application) => application.studentId.eq(studentId))
    )
    .all();

  const decodedOffers = Result.all(
    offerInputs.map((row) =>
      Schema.decodeUnknownResult(studentOfferRecordSchema)(row)
    )
  );

  if (Result.isFailure(decodedOffers)) {
    return Result.fail(decodedOffers.failure);
  }

  const rows = Result.all(decodedOffers.success.map(toOfferRow));

  if (Result.isFailure(rows)) {
    return Result.fail(rows.failure);
  }

  return Result.succeed(sortStudentOfferRows(rows.success));
};

export const loadStudentOfferDetail = async (
  client: TransactionClient,
  actor: Actor,
  offerId: string,
  now: Date
) => {
  const studentId = studentIdOf(actor);

  const offerInput = await client.orm.public.Offer.with(
    studentOfferFragment(client)
  )
    .where(slugOrIdWhere(offerId))
    .first();

  if (offerInput === null) {
    throw applicationNotFoundError("offer");
  }

  const decodedOffer = Schema.decodeUnknownResult(studentOfferRecordSchema)(
    offerInput
  );

  if (Result.isFailure(decodedOffer)) {
    return Result.fail(decodedOffer.failure);
  }

  const offer = decodedOffer.success;

  if (offer.application.studentId !== studentId) {
    throw applicationNotFoundError("offer");
  }

  const historyInputs = await client.orm.public.Offer.with(
    studentOfferFragment(client)
  )
    .where({ applicationId: offer.applicationId })
    .orderBy([(x) => x.createdAt.desc(), (x) => x.id.desc()])
    .all();

  const history = historyInputs.flatMap((row) => {
    const decoded = Schema.decodeUnknownResult(studentOfferRecordSchema)(row);

    return Result.isSuccess(decoded) ? [decoded.success] : [];
  });

  const decodedPreview = await buildOfferPreview(client, offer, studentId, now);

  if (Result.isFailure(decodedPreview)) {
    return Result.fail(decodedPreview.failure);
  }

  return toStudentOfferDetail(offer, decodedPreview.success, history);
};

export const loadOfferComparison = async (
  client: TransactionClient,
  actor: Actor,
  offerIds: string[]
) => {
  const studentId = studentIdOf(actor);

  if (offerIds.length > 3) {
    throw applicationValidationError("offer_compare_limit");
  }

  const unique = [...new Set(offerIds)];

  if (unique.length === 0) {
    return Result.succeed([] satisfies StudentOfferRow[]);
  }

  const offerInputs = await client.orm.public.Offer.with(
    studentOfferFragment(client)
  )
    .where((x) =>
      x.application.some((application) => application.studentId.eq(studentId))
    )
    .all();

  const decodedOffers = Result.all(
    offerInputs.map((row) =>
      Schema.decodeUnknownResult(studentOfferRecordSchema)(row)
    )
  );

  if (Result.isFailure(decodedOffers)) {
    return Result.fail(decodedOffers.failure);
  }

  const byRef = new Map<string, StudentOfferRecord>();

  for (const offer of decodedOffers.success) {
    byRef.set(offer.slug, offer);
    byRef.set(String(offer.id), offer);
  }

  const selected = unique.map((ref) => {
    const offer = byRef.get(ref);

    if (offer === undefined) {
      throw applicationValidationError("offer_compare_unavailable");
    }

    return toOfferRow(offer);
  });

  return Result.all(selected);
};
