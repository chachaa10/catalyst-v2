import { randomUUID } from "node:crypto";

import type { DatabaseClient, ResultType } from "@catalyst-v2/db";
import { and, optionalFilters, or } from "@catalyst-v2/db";
import type { AuditInput } from "@core/modules/audit/audit.public";
import {
  notificationConflictError,
  notificationNotFoundError,
  notificationValidationError,
} from "@core/modules/notifications/application/notification-errors";
import type { NotificationValidationReason } from "@core/modules/notifications/application/notification-errors";
import type { InboxReadsRepositoryContract } from "@core/modules/notifications/application/ports/inbox-reads-repository";
import type { InboxWritesRepositoryContract } from "@core/modules/notifications/application/ports/inbox-writes-repository";
import {
  announcementConversationAvailability,
  announcementMatchesEnrollment,
  inboxAccountCorrectionSubject,
  inboxAnnouncementSubject,
  inboxApplicationSubject,
  inboxCategoryForSubject,
  inboxCompanyComplaintSubject,
  inboxDocumentSubmissionSubject,
  inboxExternalPlacementSubject,
  inboxParticipantRoleFor,
  inboxPlacementRequestSubject,
  inboxTimeRecordSubject,
  inboxWeeklyReportSubject,
  threadClosedState,
} from "@core/modules/notifications/domain/inbox-types";
import type {
  InboxAttachmentMetaInput,
  InboxAudience,
  InboxContextCandidate,
  InboxMessageRecord,
  InboxParticipantSeed,
  InboxSubjectResolution,
  InboxThreadCandidateRecord,
} from "@core/modules/notifications/domain/inbox-types";
import { assignedAdviserIdFor } from "@core/shared/announcement-adviser";
import {
  applicationConversationAccessFor,
  applicationConversationSummaryOnlyStatuses,
} from "@core/shared/application-conversation";
import type {
  ApplicationConversationFacts,
  ApplicationConversationCompanyFacts,
} from "@core/shared/application-conversation";
import { toBigIntId } from "@core/shared/keys";
import { liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Option, pipe, Result, Schema } from "effect";

import {
  inboxAudienceOf,
  inboxMessageRecordOf,
  inboxThreadCandidateOf,
} from "./inbox-row-mappers";
import { threadSubjectTypeSchema } from "./notification-row-schemas";
import { asNotificationError } from "./persistence-errors";

type InboxRepositoryContract = InboxReadsRepositoryContract &
  InboxWritesRepositoryContract;

type NotificationDatabaseReason = Parameters<typeof asNotificationError>[1];

const dbCall = <A>(reason: NotificationDatabaseReason, run: () => Promise<A>) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, reason),
    try: run,
  });

const decode = <A>(
  reason: NotificationDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asNotificationError(cause, reason));

const requireRelation = <T>(value: T | null): T => {
  if (value === null) {
    throw notificationNotFoundError("conversation");
  }

  return value;
};

const runWithClient = async <A>(
  client: DatabaseClient,
  run: (tx: DatabaseClient) => Promise<A>
) => await run(client);

const requireBigInt = (value: string, reason: NotificationValidationReason) => {
  const parsed = toBigIntId(value);

  if (parsed === null) {
    throw notificationValidationError(reason);
  }

  return parsed;
};

interface IdentityWhere {
  id?: bigint;
  slug?: string;
}

interface ResolveInboxSubjectInput {
  actorId: string;
  actorRole: string;
  now?: Date;
  purpose?: "inbox" | "inquiry";
  subjectId: string | null;
  subjectSlug: string | null;
  subjectType: string;
}

interface ConversationUserRow {
  archivedAt: Date | null;
  banned: boolean;
  email: string;
  id: bigint;
  name: string | null;
  role: string;
  status: string;
}

const activeConversationUser = (user: ConversationUserRow | null) =>
  user !== null &&
  user.status === "active" &&
  user.archivedAt === null &&
  !user.banned;

const conversationUserFields = [
  "archivedAt",
  "banned",
  "email",
  "id",
  "name",
  "role",
  "status",
] as const;

const audienceUserFields = ["email", "id", "name", "role"] as const;

const applicationConversationQuery = (client: DatabaseClient) =>
  client.orm.public.Application.select("id", "slug", "status", "studentId")
    .include("posting", (posting) =>
      posting
        .select("positionTitle", "takedownStatus")
        .include("company", (company) =>
          company
            .select(
              "archivedAt",
              "employerUserId",
              "id",
              "registeredName",
              "status",
              "vacantAt"
            )
            .include("companyRepresentatives", (representative) =>
              representative
                .orderBy((r) => r.id.asc())
                .where((r) =>
                  and(
                    r.isAuthorizedRepresentative.eq(true),
                    r.status.eq("active"),
                    r.userId.isNotNull()
                  )
                )
                .include("user", (user) =>
                  user.select(...conversationUserFields)
                )
            )
            .include("employerClaims", (claim) =>
              claim
                .orderBy((c) => c.id.asc())
                .where({ status: "approved" })
                .include("claimant", (user) =>
                  user.select(...conversationUserFields)
                )
            )
            .include("employerUser", (user) =>
              user.select(...conversationUserFields)
            )
        )
    )
    .include("student", (user) => user.select(...conversationUserFields));

type ApplicationConversationRow = ResultType<
  ReturnType<typeof applicationConversationQuery>
>;

interface ConversationFactsResult {
  readonly facts: ApplicationConversationFacts;
  readonly primaryRepresentative: ConversationUserRow | null;
  readonly representativeUsers: ConversationUserRow[];
}

const conversationFactsOf = (application: ApplicationConversationRow) => {
  const company = requireRelation(requireRelation(application.posting).company);

  const employerUser =
    company.employerUser !== null &&
    activeConversationUser(company.employerUser)
      ? company.employerUser
      : null;

  const activeRepresentatives = company.companyRepresentatives.flatMap((row) =>
    row.user !== null && activeConversationUser(row.user) ? [row.user] : []
  );

  const approvedClaimants = company.employerClaims.flatMap((row) =>
    row.claimant !== null && activeConversationUser(row.claimant)
      ? [row.claimant]
      : []
  );

  const representativeUsers: ConversationUserRow[] = [];
  const seen = new Set<string>();

  for (const user of [
    ...(employerUser === null ? [] : [employerUser]),
    ...activeRepresentatives,
    ...approvedClaimants,
  ]) {
    const id = String(user.id);

    if (!seen.has(id)) {
      seen.add(id);
      representativeUsers.push(user);
    }
  }

  const companyFacts: ApplicationConversationCompanyFacts = {
    archivedAt: company.archivedAt,
    employerUserId: employerUser === null ? null : String(employerUser.id),
    status: company.status,
    vacantAt: company.vacantAt,
  };

  const facts: ApplicationConversationFacts = {
    activeRepresentativeUserIds: activeRepresentatives.map((user) =>
      String(user.id)
    ),
    approvedClaimantUserIds: approvedClaimants.map((user) => String(user.id)),
    company: companyFacts,
    status: application.status,
    studentId: String(application.studentId),
    takedownStatus: requireRelation(application.posting).takedownStatus,
  };

  return {
    facts,
    primaryRepresentative: representativeUsers[0] ?? null,
    representativeUsers,
  } satisfies ConversationFactsResult;
};

const applicationConversationRowFor = async (
  db: DatabaseClient,
  applicationId: bigint
) =>
  await applicationConversationQuery(db).where({ id: applicationId }).first();

const participantSeedsFor = (
  application: ApplicationConversationRow,
  participantIds: readonly string[]
) =>
  participantIds.map((userId) => {
    const participantRole: InboxParticipantSeed["participantRole"] =
      userId === String(application.studentId)
        ? "student"
        : "company_representative";

    return { participantRole, userId } satisfies InboxParticipantSeed;
  });

export const applicationConversationAccessForActor = async (
  db: DatabaseClient,
  input: { actorId: string; applicationSlug: string }
) => {
  const actorId = toBigIntId(input.actorId);

  if (actorId === null) {
    return null;
  }

  const actor = await db.orm.public.User.select(
    "archivedAt",
    "banned",
    "role",
    "status"
  )
    .where({ id: actorId })
    .first();

  if (
    actor === null ||
    actor.status !== "active" ||
    actor.archivedAt !== null ||
    actor.banned
  ) {
    return null;
  }

  const application = await applicationConversationQuery(db)
    .where({ slug: input.applicationSlug })
    .first();

  if (application === null) {
    return null;
  }

  const { facts } = conversationFactsOf(application);

  return applicationConversationAccessFor({
    actor: { role: actor.role, userId: input.actorId },
    facts,
  });
};

type InboxSubjectResolver = (
  db: DatabaseClient,
  actorId: bigint,
  identity: IdentityWhere,
  input: ResolveInboxSubjectInput
) => Promise<Result.Result<InboxSubjectResolution, RowDecodeError>>;

const enrollmentFactsFor = async (db: DatabaseClient, studentId: bigint) =>
  await db.orm.public.Enrollment.select(
    "programId",
    "sectionId",
    "termId",
    "yearLevel"
  )
    .where({ status: "enrolled", studentId })
    .all();

const unauthorized = () =>
  ({ authorized: false }) satisfies InboxSubjectResolution;

const nowOrCurrent = (now: Date | undefined) => now ?? new Date();

const threadCore = (client: DatabaseClient) =>
  client.orm.public.CommunicationThread.select(
    "createdAt",
    "id",
    "slug",
    "status",
    "subjectId",
    "subjectSlug",
    "subjectType",
    "title",
    "updatedAt"
  )
    .include("threadMessages", (message) =>
      message
        .orderBy([(m) => m.createdAt.desc(), (m) => m.id.desc()])
        .limit(1)
        .select("body", "createdAt", "senderId")
        .include("sender", (sender) => sender.select("name"))
    )
    .include("threadParticipants", (participant) =>
      participant
        .select("participantRole", "userId")
        .include("user", (user) => user.select("email", "name", "role"))
    );

const normalizeThreadRow = (
  row: ResultType<ReturnType<typeof threadCore>>
) => ({
  ...row,
  threadMessages: row.threadMessages.map((message) => ({
    ...message,
    sender: requireRelation(message.sender),
  })),
  threadParticipants: row.threadParticipants.map((participant) => ({
    ...participant,
    user: requireRelation(participant.user),
  })),
});

const messageCore = (client: DatabaseClient) =>
  client.orm.public.ThreadMessage.select(
    "body",
    "createdAt",
    "id",
    "senderId",
    "slug"
  )
    .include("sender", (sender) => sender.select("name", "role"))
    .include("threadMessageFiles", (link) =>
      link
        .orderBy((f) => f.createdAt.asc())
        .include("file", (file) =>
          file.select("mimeType", "originalFilename", "sizeBytes", "slug")
        )
    );

const messageCheck = (client: DatabaseClient) =>
  client.orm.public.ThreadMessage.select(
    "body",
    "createdAt",
    "id",
    "senderId",
    "slug",
    "threadId"
  )
    .include("sender", (sender) => sender.select("name", "role"))
    .include("threadMessageFiles", (link) =>
      link
        .orderBy((f) => f.createdAt.asc())
        .include("file", (file) =>
          file.select("mimeType", "originalFilename", "sizeBytes", "slug")
        )
    );

const normalizeMessageCoreRow = (
  row: ResultType<ReturnType<typeof messageCore>>
) => ({
  ...row,
  sender: requireRelation(row.sender),
  threadMessageFiles: row.threadMessageFiles.map((link) => ({
    ...link,
    file: requireRelation(link.file),
  })),
});

const normalizeMessageCheckRow = (
  row: ResultType<ReturnType<typeof messageCheck>>
) => ({
  ...row,
  sender: requireRelation(row.sender),
  threadMessageFiles: row.threadMessageFiles.map((link) => ({
    ...link,
    file: requireRelation(link.file),
  })),
});

const unreadCountFor = async (
  db: DatabaseClient,
  input: { lastReadAt: Date | null; threadId: bigint; userId: bigint }
) => {
  const { lastReadAt } = input;

  const query = db.orm.public.ThreadMessage.where((message) =>
    and(message.threadId.eq(input.threadId), message.senderId.neq(input.userId))
  ).with((q) =>
    lastReadAt === null
      ? q
      : q.where((message) => message.createdAt.gt(lastReadAt))
  );

  const result = await query.aggregate((aggregate) => ({
    total: aggregate.count(),
  }));

  return result.total;
};

const listInboxCandidatesImpl = (
  db: DatabaseClient,
  input: { userId: string }
) =>
  Effect.gen(function* listInboxCandidatesEffect() {
    const userId = toBigIntId(input.userId);

    if (userId === null) {
      return [] satisfies InboxThreadCandidateRecord[];
    }

    const rows = yield* dbCall(
      "read_conversations",
      async () =>
        await db.orm.public.ThreadParticipant.orderBy((participant) =>
          participant.joinedAt.desc()
        )
          .select("lastReadAt")
          .where({ userId })
          .include("thread", (thread) =>
            thread
              .select(
                "createdAt",
                "id",
                "slug",
                "status",
                "subjectId",
                "subjectSlug",
                "subjectType",
                "title",
                "updatedAt"
              )
              .include("threadMessages", (message) =>
                message
                  .orderBy([(m) => m.createdAt.desc(), (m) => m.id.desc()])
                  .limit(1)
                  .select("body", "createdAt", "senderId")
                  .include("sender", (sender) => sender.select("name"))
              )
              .include("threadParticipants", (participant) =>
                participant
                  .select("participantRole", "userId")
                  .include("user", (user) =>
                    user.select("email", "name", "role")
                  )
              )
          )
          .all()
    );

    const results = yield* dbCall(
      "read_conversations",
      async () =>
        await Promise.all(
          rows.map(async (row) =>
            inboxThreadCandidateOf(
              normalizeThreadRow(requireRelation(row.thread)),
              row.lastReadAt,
              await unreadCountFor(db, {
                lastReadAt: row.lastReadAt,
                threadId: requireRelation(row.thread).id,
                userId,
              })
            )
          )
        )
    );

    return yield* decode("read_conversations", Result.all(results));
  });

const findInboxThreadImpl = (
  db: DatabaseClient,
  input: { threadSlug: string; userId: string }
) =>
  Effect.gen(function* findInboxThreadEffect() {
    const userId = toBigIntId(input.userId);

    if (userId === null) {
      return null;
    }

    const row = yield* dbCall(
      "read_conversation",
      async () =>
        await db.orm.public.ThreadParticipant.select("lastReadAt")
          .where((participant) =>
            and(
              participant.thread.some((thread) =>
                thread.slug.eq(input.threadSlug)
              ),
              participant.userId.eq(userId)
            )
          )
          .include("thread", (thread) =>
            thread
              .select(
                "createdAt",
                "id",
                "slug",
                "status",
                "subjectId",
                "subjectSlug",
                "subjectType",
                "title",
                "updatedAt"
              )
              .include("threadMessages", (message) =>
                message
                  .orderBy([(m) => m.createdAt.desc(), (m) => m.id.desc()])
                  .limit(1)
                  .select("body", "createdAt", "senderId")
                  .include("sender", (sender) => sender.select("name"))
              )
              .include("threadParticipants", (participant) =>
                participant
                  .select("participantRole", "userId")
                  .include("user", (user) =>
                    user.select("email", "name", "role")
                  )
              )
          )
          .first()
    );

    if (row === null) {
      return null;
    }

    const unreadCount = yield* dbCall(
      "read_conversation",
      async () =>
        await unreadCountFor(db, {
          lastReadAt: row.lastReadAt,
          threadId: requireRelation(row.thread).id,
          userId,
        })
    );

    return yield* decode(
      "read_conversation",
      inboxThreadCandidateOf(
        normalizeThreadRow(requireRelation(row.thread)),
        row.lastReadAt,
        unreadCount
      )
    );
  });

const findInboxThreadBySlugImpl = (
  db: DatabaseClient,
  input: { threadSlug: string }
) =>
  Effect.gen(function* findInboxThreadBySlugEffect() {
    const row = yield* dbCall(
      "read_conversation",
      async () => await threadCore(db).where({ slug: input.threadSlug }).first()
    );

    if (row === null) {
      return null;
    }

    return yield* decode(
      "read_conversation",
      inboxThreadCandidateOf(normalizeThreadRow(row), null, 0)
    );
  });

const findInboxThreadForSubjectImpl = (
  db: DatabaseClient,
  input: { subjectId: string; subjectType: string }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "check_existing_conversation"),
    try: async () => {
      const subjectId = toBigIntId(input.subjectId);

      const subjectType = Schema.decodeUnknownOption(threadSubjectTypeSchema)(
        input.subjectType
      );

      if (subjectId === null || Option.isNone(subjectType)) {
        return null;
      }

      const thread = await db.orm.public.CommunicationThread.select(
        "slug",
        "status"
      )
        .orderBy([(t) => t.createdAt.asc(), (t) => t.id.asc()])
        .where({ subjectId, subjectType: subjectType.value })
        .first();

      return thread === null
        ? null
        : { slug: thread.slug, status: thread.status };
    },
  });

const markInboxThreadReadImpl = (
  db: DatabaseClient,
  input: { now: Date; threadId: string; userId: string }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "mark_conversation_read"),
    try: async () => {
      const threadId = toBigIntId(input.threadId);
      const userId = toBigIntId(input.userId);

      if (threadId === null || userId === null) {
        return;
      }

      await db.execute(
        db.raw.sql`
          UPDATE "thread_participants"
          SET "last_read_at" = GREATEST(
            COALESCE("last_read_at", ${input.now.toISOString()}::timestamptz),
            ${input.now.toISOString()}::timestamptz
          )
          WHERE "thread_id" = ${threadId} AND "user_id" = ${userId}
        `
          .affectedCount()
          .build()
      );
    },
  }).pipe(Effect.asVoid);

const listInboxMessagesImpl = (
  db: DatabaseClient,
  input: { threadId: string }
) =>
  Effect.gen(function* listInboxMessagesEffect() {
    const threadId = toBigIntId(input.threadId);

    if (threadId === null) {
      return [] satisfies InboxMessageRecord[];
    }

    const rows = yield* dbCall(
      "read_messages",
      async () =>
        await messageCore(db)
          .orderBy([(m) => m.createdAt.asc(), (m) => m.id.asc()])
          .where({ threadId })
          .all()
    );

    return yield* decode(
      "read_messages",
      Result.all(
        rows.map((row) => inboxMessageRecordOf(normalizeMessageCoreRow(row)))
      )
    );
  });

const resolveInboxSubjectByType = {
  internship_application: async (db, actorId, identity, input) => {
    const application = await applicationConversationQuery(db)
      .with(optionalFilters({ id: identity.id, slug: identity.slug }))
      .first();

    if (application === null) {
      return Result.succeed(unauthorized());
    }

    const { facts, primaryRepresentative } = conversationFactsOf(application);

    const access = applicationConversationAccessFor({
      actor: { role: input.actorRole, userId: String(actorId) },
      facts,
    });

    if (!access.authorized) {
      return Result.succeed(unauthorized());
    }

    const audienceUser =
      input.actorRole === "student"
        ? primaryRepresentative
        : requireRelation(application.student);

    return Result.map(inboxAudienceOf(audienceUser), (audience) =>
      inboxApplicationSubject({
        applicationId: String(application.id),
        applicationSlug: application.slug,
        audience,
        canAttach: access.canAttach,
        canReply: access.canReply,
        companyName: requireRelation(
          requireRelation(application.posting).company
        ).registeredName,
        participants: participantSeedsFor(application, access.participantIds),
        positionTitle: requireRelation(application.posting).positionTitle,
        recordHref:
          input.actorRole === "student"
            ? `/student/applications/${application.slug}`
            : `/company-representative/applications/${application.slug}`,
        visibleParticipantIds: access.participantIds,
      })
    );
  },
  external_placement_request: async (db, actorId, identity) => {
    const request = await db.orm.public.ExternalPlacementRequest.select(
      "id",
      "positionTitle",
      "slug"
    )
      .with(optionalFilters({ id: identity.id, slug: identity.slug }))
      .where({ studentId: actorId })
      .include("company", (company) => company.select("registeredName"))
      .include("placement", (placement) =>
        placement.include("adviser", (user) =>
          user.select(...audienceUserFields)
        )
      )
      .include("reviewedByAdviser", (user) =>
        user.select(...audienceUserFields)
      )
      .first();

    if (request === null) {
      return Result.succeed(unauthorized());
    }

    return Result.map(
      inboxAudienceOf(request.placement?.adviser ?? request.reviewedByAdviser),
      (audience) =>
        inboxExternalPlacementSubject({
          audience,
          companyName: requireRelation(request.company).registeredName,
          positionTitle: request.positionTitle,
          requestId: String(request.id),
          requestSlug: request.slug,
        })
    );
  },
  weekly_report: async (db, actorId, identity) => {
    const report = await db.orm.public.WeeklyReport.select(
      "id",
      "slug",
      "weekStartDate"
    )
      .with(optionalFilters({ id: identity.id, slug: identity.slug }))
      .where({ studentId: actorId })
      .include("placement", (placement) =>
        placement
          .include("adviser", (user) => user.select(...audienceUserFields))
          .include("company", (company) => company.select("registeredName"))
      )
      .first();

    if (report === null) {
      return Result.succeed(unauthorized());
    }

    return Result.map(
      inboxAudienceOf(requireRelation(report.placement).adviser),
      (audience) =>
        inboxWeeklyReportSubject({
          audience,
          companyName: requireRelation(
            requireRelation(report.placement).company
          ).registeredName,
          reportId: String(report.id),
          reportSlug: report.slug,
          weekStartDate: new Date(report.weekStartDate),
        })
    );
  },
  time_record: async (db, actorId, identity) => {
    const record = await db.orm.public.TimeRecord.select(
      "id",
      "slug",
      "workDate"
    )
      .with(optionalFilters({ id: identity.id, slug: identity.slug }))
      .where({ studentId: actorId })
      .include("placement", (placement) =>
        placement
          .include("adviser", (user) => user.select(...audienceUserFields))
          .include("company", (company) => company.select("registeredName"))
      )
      .first();

    if (record === null) {
      return Result.succeed(unauthorized());
    }

    return Result.map(
      inboxAudienceOf(requireRelation(record.placement).adviser),
      (audience) =>
        inboxTimeRecordSubject({
          audience,
          companyName: requireRelation(
            requireRelation(record.placement).company
          ).registeredName,
          recordId: String(record.id),
          recordSlug: record.slug,
          workDate: new Date(record.workDate),
        })
    );
  },
  document_submission: async (db, actorId, identity) => {
    const submission = await db.orm.public.DocumentSubmission.select(
      "id",
      "slug"
    )
      .with(optionalFilters({ id: identity.id, slug: identity.slug }))
      .where((row) =>
        or(
          row.studentId.eq(actorId),
          row.placement.some((placement) => placement.studentId.eq(actorId))
        )
      )
      .include("placement", (placement) =>
        placement
          .include("adviser", (user) => user.select(...audienceUserFields))
          .include("company", (company) => company.select("registeredName"))
      )
      .include("requirement", (requirement) => requirement.select("name"))
      .first();

    if (submission === null) {
      return Result.succeed(unauthorized());
    }

    return Result.map(
      inboxAudienceOf(requireRelation(submission.placement).adviser),
      (audience) =>
        inboxDocumentSubmissionSubject({
          audience,
          companyName: requireRelation(
            requireRelation(submission.placement).company
          ).registeredName,
          requirementName: requireRelation(submission.requirement).name,
          submissionId: String(submission.id),
          submissionSlug: submission.slug,
        })
    );
  },
  placement_request: async (db, actorId, identity) => {
    const request = await db.orm.public.PlacementChangeRequest.select(
      "id",
      "requestType",
      "requestedById",
      "slug"
    )
      .with(optionalFilters({ id: identity.id, slug: identity.slug }))
      .where((row) =>
        or(
          row.placement.some((placement) => placement.studentId.eq(actorId)),
          row.requestedById.eq(actorId)
        )
      )
      .include("placement", (placement) =>
        placement
          .select("studentId")
          .include("adviser", (user) => user.select(...audienceUserFields))
          .include("company", (company) => company.select("registeredName"))
      )
      .first();

    if (
      request === null ||
      (requireRelation(request.placement).studentId !== actorId &&
        request.requestedById !== actorId)
    ) {
      return Result.succeed(unauthorized());
    }

    return Result.map(
      inboxAudienceOf(requireRelation(request.placement).adviser),
      (audience) =>
        inboxPlacementRequestSubject({
          audience,
          companyName: requireRelation(
            requireRelation(request.placement).company
          ).registeredName,
          requestId: String(request.id),
          requestSlug: request.slug,
          requestType: request.requestType,
        })
    );
  },
  account_correction: async (db, actorId, identity) => {
    const request = await db.orm.public.AccountCorrectionRequest.select(
      "id",
      "requesterId",
      "slug",
      "targetUserId"
    )
      .with(optionalFilters({ id: identity.id, slug: identity.slug }))
      .where((row) =>
        or(row.requesterId.eq(actorId), row.targetUserId.eq(actorId))
      )
      .include("reviewer", (user) => user.select(...audienceUserFields))
      .first();

    if (request === null) {
      return Result.succeed(unauthorized());
    }

    return Result.map(
      inboxAudienceOf(requireRelation(request.reviewer)),
      (audience) =>
        inboxAccountCorrectionSubject({
          audience,
          requestId: String(request.id),
          requestSlug: request.slug,
        })
    );
  },
  company_complaint: async (db, actorId, identity) => {
    const complaint = await db.orm.public.CompanyComplaint.select(
      "id",
      "slug",
      "subject"
    )
      .with(optionalFilters({ id: identity.id, slug: identity.slug }))
      .where({ complainantId: actorId })
      .include("assignedManager", (user) => user.select(...audienceUserFields))
      .first();

    if (complaint === null) {
      return Result.succeed(unauthorized());
    }

    return Result.map(
      inboxAudienceOf(requireRelation(complaint.assignedManager)),
      (audience) =>
        inboxCompanyComplaintSubject({
          audience,
          complaintId: String(complaint.id),
          complaintSlug: complaint.slug,
          subject: complaint.subject,
        })
    );
  },
  announcement: async (db, actorId, identity, input) => {
    const now = nowOrCurrent(input.now);

    const announcement = await db.orm.public.Announcement.select(
      "archivedAt",
      "id",
      "programId",
      "publishAt",
      "scopeType",
      "sectionId",
      "slug",
      "status",
      "termId",
      "title",
      "yearLevel"
    )
      .with(optionalFilters({ id: identity.id, slug: identity.slug }))
      .where((row) =>
        or(
          row.audienceResolved.eq(false),
          row.announcementReceipts.some((receipt) => receipt.userId.eq(actorId))
        )
      )
      .include("author", (user) => user.select(...audienceUserFields))
      .first();

    if (
      announcement === null ||
      requireRelation(announcement.author).role !== "adviser" ||
      announcement.programId === null ||
      announcement.termId === null
    ) {
      return Result.succeed(unauthorized());
    }

    if (
      !announcementConversationAvailability(announcement, {
        now,
        purpose: input.purpose,
      })
    ) {
      return Result.succeed(unauthorized());
    }

    const assignment = await db.orm.public.AdviserAssignment.select("id")
      .where((row) =>
        and(
          row.adviserId.eq(requireRelation(announcement.author).id),
          row.adviser.some((user) =>
            and(
              user.status.eq("active"),
              user.archivedAt.eq(null),
              user.banned.eq(false),
              user.role.eq("adviser")
            )
          ),
          row.programId.eq(announcement.programId),
          row.termId.eq(requireRelation(announcement.termId)),
          row.status.eq("active"),
          row.revokedAt.eq(null),
          row.sectionId.eq(null),
          row.yearLevel.eq(null)
        )
      )
      .first();

    if (assignment === null) {
      return Result.succeed(unauthorized());
    }

    const enrollments = await enrollmentFactsFor(db, actorId);
    const current = await assignedAdviserIdFor(db, actorId, enrollments);

    if (Result.isFailure(current)) {
      return Result.fail(current.failure);
    }

    if (
      current.success !== String(requireRelation(announcement.author).id) ||
      !enrollments.some((enrollment) =>
        announcementMatchesEnrollment(announcement, enrollment)
      )
    ) {
      return Result.succeed(unauthorized());
    }

    return Result.map(
      inboxAudienceOf(requireRelation(announcement.author)),
      (audience) =>
        inboxAnnouncementSubject({
          announcementId: String(announcement.id),
          announcementSlug: announcement.slug,
          audience,
          authorName: requireRelation(announcement.author).name,
          title: announcement.title,
        })
    );
  },
} satisfies Record<string, InboxSubjectResolver>;

const inboxSubjectResolvers = new Map<string, InboxSubjectResolver>(
  Object.entries(resolveInboxSubjectByType)
);

interface InboxActorRow {
  readonly archivedAt: Date | null;
  readonly banned: boolean;
  readonly role: string;
  readonly status: string;
}

const activeInboxActorRole = (actor: InboxActorRow | null) => {
  if (
    actor === null ||
    actor.status !== "active" ||
    actor.archivedAt !== null ||
    actor.banned
  ) {
    return null;
  }

  if (actor.role !== "student" && actor.role !== "company_representative") {
    return null;
  }

  return actor.role;
};

const resolveInboxSubjectRecord = async (
  db: DatabaseClient,
  input: Omit<ResolveInboxSubjectInput, "actorRole">
) => {
  const actorId = toBigIntId(input.actorId);

  if (actorId === null) {
    return Result.succeed(unauthorized());
  }

  const slug = input.subjectSlug?.trim() ?? "";

  const numericId =
    input.subjectId === null ? null : toBigIntId(input.subjectId);

  if (slug.length === 0 && numericId === null) {
    return Result.succeed(unauthorized());
  }

  const identity: IdentityWhere = {
    ...(slug.length > 0 ? { slug } : {}),
    ...(numericId === null ? {} : { id: numericId }),
  };

  if (identity === null) {
    return Result.succeed(unauthorized());
  }

  const resolve = inboxSubjectResolvers.get(input.subjectType);

  if (resolve === undefined) {
    return Result.succeed(unauthorized());
  }

  const actorRole = activeInboxActorRole(
    await db.orm.public.User.select("archivedAt", "banned", "role", "status")
      .where({ id: actorId })
      .first()
  );

  if (actorRole === null) {
    return Result.succeed(unauthorized());
  }

  if (
    actorRole === "company_representative" &&
    input.subjectType !== "internship_application"
  ) {
    return Result.succeed(unauthorized());
  }

  return await resolve(db, actorId, identity, { ...input, actorRole });
};

const resolveInboxSubjectImpl = (
  db: DatabaseClient,
  input: Omit<ResolveInboxSubjectInput, "actorRole">
) =>
  Effect.gen(function* resolveInboxSubjectEffect() {
    const result = yield* dbCall(
      "check_conversation_record",
      async () => await resolveInboxSubjectRecord(db, input)
    );

    return yield* decode("check_conversation_record", result);
  });

const representativeContextCandidates = async (
  db: DatabaseClient,
  actorId: bigint
) => {
  const companies = await db.orm.public.Company.select("id")
    .where((company) =>
      and(
        company.archivedAt.eq(null),
        company.vacantAt.eq(null),
        or(
          company.employerUserId.eq(actorId),
          company.companyRepresentatives.some((representative) =>
            and(
              representative.isAuthorizedRepresentative.eq(true),
              representative.status.eq("active"),
              representative.userId.eq(actorId)
            )
          )
        )
      )
    )
    .all();

  if (companies.length === 0) {
    return [] satisfies InboxContextCandidate[];
  }

  const applications = await db.orm.public.Application.select("id", "slug")
    .orderBy((application) => application.updatedAt.desc())
    .limit(8)
    .where((application) =>
      and(
        application.posting.some((posting) =>
          posting.companyId.in(companies.map((company) => company.id))
        ),
        application.status.notIn([
          ...applicationConversationSummaryOnlyStatuses,
        ])
      )
    )
    .all();

  return applications.map(
    (row) =>
      ({
        subjectId: String(row.id),
        subjectSlug: row.slug,
        subjectType: "internship_application",
      }) satisfies InboxContextCandidate
  );
};

const studentContextCandidates = async (
  db: DatabaseClient,
  actorId: bigint
) => {
  const [
    applications,
    externalRequests,
    reports,
    requests,
    submissions,
    corrections,
    complaints,
  ] = await Promise.all([
    db.orm.public.Application.select("id", "slug")
      .orderBy((row) => row.updatedAt.desc())
      .limit(3)
      .where((row) =>
        and(
          row.status.notIn([...applicationConversationSummaryOnlyStatuses]),
          row.studentId.eq(actorId)
        )
      )
      .all(),
    db.orm.public.ExternalPlacementRequest.select("id", "slug")
      .orderBy((row) => row.updatedAt.desc())
      .limit(3)
      .where((row) =>
        and(
          row.status.notIn(["draft", "rejected", "withdrawn"]),
          row.studentId.eq(actorId)
        )
      )
      .all(),
    db.orm.public.WeeklyReport.select("id", "slug")
      .orderBy((row) => row.weekStartDate.desc())
      .limit(3)
      .where({ studentId: actorId })
      .all(),
    db.orm.public.PlacementChangeRequest.select("id", "slug")
      .orderBy((row) => row.createdAt.desc())
      .limit(3)
      .where((row) =>
        or(
          row.placement.some((placement) => placement.studentId.eq(actorId)),
          row.requestedById.eq(actorId)
        )
      )
      .all(),
    db.orm.public.DocumentSubmission.select("id", "slug")
      .orderBy((row) => row.updatedAt.desc())
      .limit(3)
      .where((row) =>
        or(
          row.placement.some((placement) => placement.studentId.eq(actorId)),
          row.studentId.eq(actorId)
        )
      )
      .all(),
    db.orm.public.AccountCorrectionRequest.select("id", "slug")
      .orderBy((row) => row.createdAt.desc())
      .limit(3)
      .where((row) =>
        or(row.requesterId.eq(actorId), row.targetUserId.eq(actorId))
      )
      .all(),
    db.orm.public.CompanyComplaint.select("id", "slug")
      .orderBy((row) => row.createdAt.desc())
      .limit(3)
      .where({ complainantId: actorId })
      .all(),
  ]);

  return [
    ...applications.map((row) => ({
      subjectId: String(row.id),
      subjectSlug: row.slug,
      subjectType: "internship_application",
    })),
    ...externalRequests.map((row) => ({
      subjectId: String(row.id),
      subjectSlug: row.slug,
      subjectType: "external_placement_request",
    })),
    ...reports.map((row) => ({
      subjectId: String(row.id),
      subjectSlug: row.slug,
      subjectType: "weekly_report",
    })),
    ...requests.map((row) => ({
      subjectId: String(row.id),
      subjectSlug: row.slug,
      subjectType: "placement_request",
    })),
    ...submissions.map((row) => ({
      subjectId: String(row.id),
      subjectSlug: row.slug,
      subjectType: "document_submission",
    })),
    ...corrections.map((row) => ({
      subjectId: String(row.id),
      subjectSlug: row.slug,
      subjectType: "account_correction",
    })),
    ...complaints.map((row) => ({
      subjectId: String(row.id),
      subjectSlug: row.slug,
      subjectType: "company_complaint",
    })),
  ].filter(
    (candidate) => inboxCategoryForSubject(candidate.subjectType) !== null
  );
};

const listInboxContextCandidatesImpl = (
  db: DatabaseClient,
  input: { actorId: string }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "read_conversation_records"),
    try: async () => {
      const actorId = toBigIntId(input.actorId);

      if (actorId === null) {
        return [] satisfies InboxContextCandidate[];
      }

      const actor = await db.orm.public.User.select("role")
        .where({ id: actorId })
        .first();

      if (actor?.role === "company_representative") {
        return await representativeContextCandidates(db, actorId);
      }

      return await studentContextCandidates(db, actorId);
    },
  });

const findInboxThreadBySubjectImpl = (
  db: DatabaseClient,
  input: {
    audienceId: string;
    subjectId: string;
    subjectType: string;
    userId: string;
  }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "check_existing_conversation"),
    try: async () => {
      const subjectId = toBigIntId(input.subjectId);
      const userId = toBigIntId(input.userId);
      const audienceId = toBigIntId(input.audienceId);

      if (subjectId === null || userId === null || audienceId === null) {
        return null;
      }

      const subjectType = Schema.decodeUnknownOption(threadSubjectTypeSchema)(
        input.subjectType
      );

      if (Option.isNone(subjectType)) {
        return null;
      }

      const thread = await db.orm.public.CommunicationThread.select(
        "slug",
        "status"
      )
        .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
        .where((row) =>
          and(
            row.subjectId.eq(subjectId),
            row.subjectType.eq(subjectType.value),
            row.threadParticipants.some((participant) =>
              participant.userId.eq(userId)
            ),
            ...(input.subjectType === "announcement"
              ? []
              : [
                  row.threadParticipants.some((participant) =>
                    participant.userId.eq(audienceId)
                  ),
                ])
          )
        )
        .first();

      return thread === null
        ? null
        : { slug: thread.slug, status: thread.status };
    },
  });

const createInboxThreadImpl = (
  db: DatabaseClient,
  input: {
    actorId: string;
    actorRole: string;
    audience: InboxAudience;
    now: Date;
    subjectId: string;
    subjectSlug: string;
    subjectType: string;
    title: string;
  }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "start_conversation"),
    try: async () =>
      await runWithClient(db, async (tx) => {
        const actorId = requireBigInt(input.actorId, "student_record_missing");

        const audienceId = requireBigInt(
          input.audience.userId,
          "staff_record_missing"
        );

        const subjectId = requireBigInt(input.subjectId, "record_missing");

        const subjectType = Schema.decodeUnknownOption(threadSubjectTypeSchema)(
          input.subjectType
        );

        if (Option.isNone(subjectType)) {
          throw notificationValidationError("record_missing");
        }

        const thread = await tx.orm.public.CommunicationThread.select(
          "slug"
        ).create({
          createdById: actorId,
          slug: `inbox-${randomUUID()}`,
          status: "open",
          subjectId,
          subjectSlug: input.subjectSlug,
          subjectType: subjectType.value,
          threadParticipants: (participants) =>
            participants.create([
              {
                lastReadAt: input.now,
                participantRole: inboxParticipantRoleFor(input.actorRole),
                userId: actorId,
              },
              {
                lastReadAt: null,
                participantRole: inboxParticipantRoleFor(input.audience.role),
                userId: audienceId,
              },
            ]),
          title: input.title,
        });

        const auditEvents: AuditInput[] = [
          {
            action: "inbox.thread.start",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: {
              audienceId: input.audience.userId,
              subjectSlug: input.subjectSlug,
              subjectType: input.subjectType,
            },
            outcome: "done",
            targetId: thread.slug,
            targetType: "communication_thread",
          },
        ];

        return { auditEvents, slug: thread.slug };
      }),
  });

const ensureApplicationConversationThreadImpl = (
  db: DatabaseClient,
  input: {
    actorId: string;
    actorRole: string;
    now: Date;
    participants: readonly InboxParticipantSeed[];
    subjectId: string;
    subjectSlug: string;
    title: string;
  }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "start_conversation"),
    try: async () =>
      await runWithClient(db, async (tx) => {
        const actorId = requireBigInt(input.actorId, "student_record_missing");
        const subjectId = requireBigInt(input.subjectId, "record_missing");
        const lockKey = `application-thread:${input.subjectId}`;

        await tx.execute(
          tx.raw
            .sql`SELECT pg_advisory_xact_lock(hashtext('catalyst-application-thread'), hashtext(${lockKey}))`
            .affectedCount()
            .build()
        );

        const uniqueParticipants = new Map<string, InboxParticipantSeed>();

        for (const participant of input.participants) {
          uniqueParticipants.set(participant.userId, participant);
        }

        const participants = [...uniqueParticipants.values()].map(
          (participant) => ({
            participantRole: participant.participantRole,
            userId: requireBigInt(participant.userId, "staff_record_missing"),
          })
        );

        const existing = await tx.orm.public.CommunicationThread.select(
          "id",
          "slug"
        )
          .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
          .where({ subjectId, subjectType: "internship_application" })
          .first();

        if (existing !== null) {
          await tx.orm.public.ThreadParticipant.where((row) =>
            and(
              row.threadId.eq(existing.id),
              row.userId.notIn(participants.map((p) => p.userId))
            )
          ).deleteAndCount();

          await Promise.all(
            participants.map(
              async (participant) =>
                await tx.orm.public.ThreadParticipant.upsert({
                  create: {
                    lastReadAt:
                      participant.userId === actorId ? input.now : null,
                    participantRole: participant.participantRole,
                    threadId: existing.id,
                    userId: participant.userId,
                  },
                  update: { participantRole: participant.participantRole },
                  conflictOn: ["threadId", "userId"],
                })
            )
          );

          return { auditEvents: [], created: false, slug: existing.slug };
        }

        const thread = await tx.orm.public.CommunicationThread.select(
          "slug"
        ).create({
          createdById: actorId,
          slug: `inbox-${randomUUID()}`,
          status: "open",
          subjectId,
          subjectSlug: input.subjectSlug,
          subjectType: "internship_application",
          threadParticipants: (relation) =>
            relation.create(
              participants.map((participant) => ({
                lastReadAt: participant.userId === actorId ? input.now : null,
                participantRole: participant.participantRole,
                userId: participant.userId,
              }))
            ),
          title: input.title,
        });

        const auditEvents: AuditInput[] = [
          {
            action: "inbox.thread.start",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: {
              subjectSlug: input.subjectSlug,
              subjectType: "internship_application",
            },
            outcome: "done",
            targetId: thread.slug,
            targetType: "communication_thread",
          },
        ];

        return { auditEvents, created: true, slug: thread.slug };
      }),
  });

const createInboxMessageFiles = async (
  tx: DatabaseClient,
  actorId: bigint,
  attachments: readonly InboxAttachmentMetaInput[]
) => {
  const files = await Promise.all(
    attachments.map(
      async (attachment) =>
        await tx.orm.public.File.select("id").create({
          checksumSha256: attachment.checksumSha256,
          mimeType: attachment.mimeType.trim().toLowerCase(),
          originalFilename: attachment.fileName,
          scanStatus: "pending",
          sizeBytes: BigInt(attachment.sizeBytes),
          slug: randomUUID(),
          storageKey: attachment.storageKey,
          uploadedById: actorId,
          visibility: "private",
        })
    )
  );

  return files.map((file) => file.id);
};

const threadMessageDataFor = (input: {
  actorId: bigint;
  body: string;
  now: Date;
  slug: string;
  threadId: bigint;
}) => ({
  body: input.body,
  createdAt: input.now,
  senderId: input.actorId,
  slug: input.slug,
  threadId: input.threadId,
});

interface MessageActorRow {
  readonly archivedAt: Date | null;
  readonly banned: boolean;
  readonly role: string;
  readonly status: string;
}

const activeMessageActor = (actor: MessageActorRow | null) =>
  actor !== null &&
  actor.status === "active" &&
  actor.archivedAt === null &&
  !actor.banned &&
  (actor.role === "student" || actor.role === "company_representative")
    ? actor
    : null;

const authorizeApplicationMessageInTransaction = async (
  tx: DatabaseClient,
  input: {
    actorId: bigint;
    actorUserId: string;
    attachmentsCount: number;
    now: Date;
    subjectId: bigint;
    threadId: bigint;
  }
) => {
  const actor = activeMessageActor(
    await tx.orm.public.User.select("archivedAt", "banned", "role", "status")
      .where({ id: input.actorId })
      .first()
  );

  if (actor === null) {
    throw notificationNotFoundError("conversation");
  }

  const application = await applicationConversationRowFor(tx, input.subjectId);

  if (application === null) {
    throw notificationNotFoundError("conversation");
  }

  const access = applicationConversationAccessFor({
    actor: { role: actor.role, userId: input.actorUserId },
    facts: conversationFactsOf(application).facts,
  });

  if (!access.authorized) {
    throw notificationNotFoundError("conversation");
  }

  if (!access.canReply || (input.attachmentsCount > 0 && !access.canAttach)) {
    throw notificationConflictError("conversation_closed");
  }

  const participantIds = access.participantIds.flatMap((userId) => {
    const parsed = toBigIntId(userId);

    return parsed === null ? [] : [parsed];
  });

  await tx.orm.public.ThreadParticipant.where((row) =>
    and(row.threadId.eq(input.threadId), row.userId.notIn(participantIds))
  ).deleteAndCount();

  await tx.orm.public.ThreadParticipant.upsert({
    create: {
      lastReadAt: input.now,
      participantRole: inboxParticipantRoleFor(actor.role),
      threadId: input.threadId,
      userId: input.actorId,
    },
    update: {},
    conflictOn: ["threadId", "userId"],
  });
};

const createInboxMessageInTransaction = async (
  tx: DatabaseClient,
  input: {
    actorId: string;
    actorRole: string;
    attachments: InboxAttachmentMetaInput[];
    body: string;
    now: Date;
    slug: string;
    threadId: string;
  }
) => {
  const actorId = requireBigInt(input.actorId, "student_record_missing");

  const threadId = requireBigInt(input.threadId, "conversation_missing");

  const thread = await tx.orm.public.CommunicationThread.select(
    "id",
    "status",
    "subjectId",
    "subjectType"
  )
    .where({ id: threadId })
    .first();

  if (thread === null) {
    throw notificationNotFoundError("conversation");
  }

  if (thread.subjectType === "internship_application") {
    await authorizeApplicationMessageInTransaction(tx, {
      actorId,
      actorUserId: input.actorId,
      attachmentsCount: input.attachments.length,
      now: input.now,
      subjectId: thread.subjectId,
      threadId: thread.id,
    });
  } else {
    const participant = await tx.orm.public.ThreadParticipant.select("id")
      .where({ threadId: thread.id, userId: actorId })
      .first();

    if (participant === null) {
      throw notificationNotFoundError("conversation");
    }
  }

  if (thread.status !== "open") {
    throw notificationConflictError("conversation_closed");
  }

  const lockKey = `inbox-message:${input.slug}`;

  await tx.execute(
    tx.raw
      .sql`SELECT pg_advisory_xact_lock(hashtext('catalyst-inbox-message'), hashtext(${lockKey}))`
      .affectedCount()
      .build()
  );

  const existing = await messageCheck(tx).where({ slug: input.slug }).first();

  if (existing !== null) {
    if (existing.threadId === thread.id && existing.senderId === actorId) {
      return {
        auditEvents: [],
        duplicate: true,
        message: inboxMessageRecordOf(normalizeMessageCheckRow(existing)),
      };
    }

    throw notificationConflictError("message_save_conflict");
  }

  const data = threadMessageDataFor({
    actorId,
    body: input.body,
    now: input.now,
    slug: input.slug,
    threadId: thread.id,
  });

  const inserted = await tx.orm.public.ThreadMessage.createAndCount(
    [
      {
        body: data.body,
        createdAt: data.createdAt,
        senderId: data.senderId,
        slug: data.slug,
        threadId: data.threadId,
      },
    ],
    { onConflict: "skip" }
  );

  const created = await messageCheck(tx)
    .where({ slug: input.slug })
    .firstOrThrow();

  if (inserted === 0) {
    if (created.threadId !== thread.id || created.senderId !== actorId) {
      throw notificationConflictError("message_save_conflict");
    }

    return {
      auditEvents: [],
      duplicate: true,
      message: inboxMessageRecordOf(normalizeMessageCheckRow(created)),
    };
  }

  const fileIds = await createInboxMessageFiles(tx, actorId, input.attachments);

  if (fileIds.length > 0) {
    await tx.orm.public.ThreadMessageFile.createAndCount(
      fileIds.map((fileId) => ({ fileId, messageId: created.id }))
    );
  }

  await tx.orm.public.CommunicationThread.where({ id: thread.id })
    .select("id")
    .updateFirst({ updatedAt: input.now });

  const createdWithFiles = await messageCheck(tx)
    .where({ id: created.id })
    .firstOrThrow();

  const auditEvents: AuditInput[] = [
    {
      action: "inbox.message.send",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { attachmentCount: input.attachments.length },
      outcome: "done",
      targetId: created.slug,
      targetType: "thread_message",
    },
  ];

  return {
    auditEvents,
    duplicate: false,
    message: inboxMessageRecordOf(normalizeMessageCheckRow(createdWithFiles)),
  };
};

const createInboxMessageImpl = (
  db: DatabaseClient,
  input: {
    actorId: string;
    actorRole: string;
    attachments: InboxAttachmentMetaInput[];
    body: string;
    now: Date;
    slug: string;
    threadId: string;
  }
) =>
  Effect.gen(function* createInboxMessageEffect() {
    const result = yield* dbCall(
      "send_message",
      async () =>
        await runWithClient(
          db,
          async (tx) => await createInboxMessageInTransaction(tx, input)
        )
    );

    const { auditEvents, duplicate, message } = result;

    return yield* decode(
      "send_message",
      pipe(
        message,
        Result.map((value) => ({ auditEvents, duplicate, message: value }))
      )
    );
  });

interface SaveAnnouncementInquiryInput {
  actorId: string;
  audience: InboxAudience;
  body: string;
  messageSlug: string;
  now: Date;
  subjectId: string;
  subjectSlug: string;
  title: string;
}

interface InquiryThreadRow {
  readonly id: bigint;
  readonly slug: string;
  readonly status: string;
}

type InquiryMessageRow = ResultType<ReturnType<typeof messageCheck>>;

const resolveExistingInquiryMessage = (input: {
  actorId: bigint;
  existingThread: InquiryThreadRow | null;
  message: InquiryMessageRow;
}) => {
  if (
    input.existingThread !== null &&
    input.message.threadId === input.existingThread.id &&
    input.message.senderId === input.actorId
  ) {
    return {
      auditEvents: [],
      created: false,
      message: inboxMessageRecordOf(normalizeMessageCheckRow(input.message)),
      slug: input.existingThread.slug,
    };
  }

  throw notificationConflictError("message_save_conflict");
};

const appendInquiryMessage = async (input: {
  actorId: bigint;
  audienceId: bigint;
  existingThread: InquiryThreadRow;
  inquiry: SaveAnnouncementInquiryInput;
  tx: DatabaseClient;
}) => {
  const { actorId, audienceId, existingThread, inquiry, tx } = input;

  if (existingThread.status !== "open") {
    throw notificationConflictError(
      threadClosedState(existingThread.status) === "archived"
        ? "conversation_archived"
        : "conversation_closed"
    );
  }

  await tx.orm.public.ThreadParticipant.select("id").upsert({
    create: {
      lastReadAt: null,
      participantRole: inboxParticipantRoleFor(inquiry.audience.role),
      threadId: existingThread.id,
      userId: audienceId,
    },
    update: {},
    conflictOn: ["threadId", "userId"],
  });

  const created = await messageCore(tx).create({
    body: inquiry.body,
    createdAt: inquiry.now,
    senderId: actorId,
    slug: inquiry.messageSlug,
    threadId: existingThread.id,
  });

  await tx.orm.public.CommunicationThread.where({ id: existingThread.id })
    .select("id")
    .updateFirst({ updatedAt: inquiry.now });

  const auditEvents: AuditInput[] = [
    {
      action: "inbox.message.send",
      actorId: inquiry.actorId,
      actorRole: "student",
      metadata: { attachmentCount: 0 },
      outcome: "done",
      targetId: created.slug,
      targetType: "thread_message",
    },
  ];

  return {
    auditEvents,
    created: false,
    message: inboxMessageRecordOf(normalizeMessageCoreRow(created)),
    slug: existingThread.slug,
  };
};

const createInquiryThreadWithMessage = async (input: {
  actorId: bigint;
  audienceId: bigint;
  inquiry: SaveAnnouncementInquiryInput;
  subjectId: bigint;
  tx: DatabaseClient;
}) => {
  const { actorId, audienceId, inquiry, subjectId, tx } = input;

  const thread = await tx.orm.public.CommunicationThread.select(
    "id",
    "slug"
  ).create({
    createdById: actorId,
    slug: `inbox-${randomUUID()}`,
    status: "open",
    subjectId,
    subjectSlug: inquiry.subjectSlug,
    subjectType: "announcement",
    threadParticipants: (participants) =>
      participants.create([
        {
          lastReadAt: inquiry.now,
          participantRole: "student",
          userId: actorId,
        },
        {
          lastReadAt: null,
          participantRole: inboxParticipantRoleFor(inquiry.audience.role),
          userId: audienceId,
        },
      ]),
    title: inquiry.title,
  });

  const created = await messageCore(tx).create({
    body: inquiry.body,
    createdAt: inquiry.now,
    senderId: actorId,
    slug: inquiry.messageSlug,
    threadId: thread.id,
  });

  const auditEvents: AuditInput[] = [
    {
      action: "inbox.thread.start",
      actorId: inquiry.actorId,
      actorRole: "student",
      metadata: {
        audienceId: inquiry.audience.userId,
        subjectSlug: inquiry.subjectSlug,
        subjectType: "announcement",
      },
      outcome: "done",
      targetId: thread.slug,
      targetType: "communication_thread",
    },
    {
      action: "inbox.message.send",
      actorId: inquiry.actorId,
      actorRole: "student",
      metadata: { attachmentCount: 0 },
      outcome: "done",
      targetId: created.slug,
      targetType: "thread_message",
    },
  ];

  return {
    auditEvents,
    created: true,
    message: inboxMessageRecordOf(normalizeMessageCoreRow(created)),
    slug: thread.slug,
  };
};

const saveAnnouncementInquiryImpl = (
  db: DatabaseClient,
  inquiry: SaveAnnouncementInquiryInput
) =>
  Effect.gen(function* saveAnnouncementInquiryEffect() {
    const result = yield* dbCall(
      "send_question",
      async () =>
        await runWithClient(db, async (tx) => {
          const actorId = requireBigInt(
            inquiry.actorId,
            "student_record_missing"
          );

          const audienceId = requireBigInt(
            inquiry.audience.userId,
            "staff_record_missing"
          );

          const subjectId = requireBigInt(
            inquiry.subjectId,
            "announcement_missing"
          );

          const lockKey = `announcement-inquiry:${inquiry.subjectId}:${inquiry.actorId}`;

          await tx.execute(
            tx.raw
              .sql`SELECT pg_advisory_xact_lock(hashtext('catalyst-announcement-inquiry'), hashtext(${lockKey}))`
              .affectedCount()
              .build()
          );

          const existingThread = await tx.orm.public.CommunicationThread.select(
            "id",
            "slug",
            "status"
          )
            .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
            .where((row) =>
              and(
                row.subjectId.eq(subjectId),
                row.subjectType.eq("announcement"),
                row.threadParticipants.some((participant) =>
                  participant.userId.eq(actorId)
                )
              )
            )
            .first();

          const existingMessage = await messageCheck(tx)
            .where({ slug: inquiry.messageSlug })
            .first();

          if (existingMessage !== null) {
            return resolveExistingInquiryMessage({
              actorId,
              existingThread,
              message: existingMessage,
            });
          }

          if (existingThread !== null) {
            return await appendInquiryMessage({
              actorId,
              audienceId,
              existingThread,
              inquiry,
              tx,
            });
          }

          return await createInquiryThreadWithMessage({
            actorId,
            audienceId,
            inquiry,
            subjectId,
            tx,
          });
        })
    );

    const { auditEvents, created, message, slug } = result;

    return yield* decode(
      "send_question",
      pipe(
        message,
        Result.map((value) => ({ auditEvents, created, message: value, slug }))
      )
    );
  });

const findInboxAttachmentImpl = (
  db: DatabaseClient,
  input: { fileId: string; threadId: string }
) =>
  Effect.tryPromise({
    catch: (cause) => asNotificationError(cause, "read_attachment"),
    try: async () => {
      const threadId = toBigIntId(input.threadId);

      if (threadId === null) {
        return null;
      }

      const numericFileId = toBigIntId(input.fileId);

      const query = db.orm.public.ThreadMessageFile.include("file", (file) =>
        file.select("originalFilename", "scanStatus", "storageKey")
      ).where((link) =>
        link.message.some((message) => message.threadId.eq(threadId))
      );

      const link =
        numericFileId === null
          ? await query
              .where((row) =>
                row.file.some((file) => file.slug.eq(input.fileId))
              )
              .first()
          : await query
              .where((row) =>
                row.file.some((file) =>
                  or(file.id.eq(numericFileId), file.slug.eq(input.fileId))
                )
              )
              .first();

      if (link === null) {
        return null;
      }

      const file = requireRelation(link.file);

      if (file.scanStatus === "infected") {
        return null;
      }

      return {
        fileName: file.originalFilename,
        storageKey: file.storageKey,
      };
    },
  });

export const createPrismaInboxRepository = () =>
  ({
    createInboxMessage: (input) =>
      withActiveDatabase((db) => createInboxMessageImpl(db, input)),
    createInboxThread: (input) =>
      withActiveDatabase((db) => createInboxThreadImpl(db, input)),
    ensureApplicationConversationThread: (input) =>
      withActiveDatabase((db) =>
        ensureApplicationConversationThreadImpl(db, input)
      ),
    findInboxAttachment: (input) =>
      withActiveDatabase((db) => findInboxAttachmentImpl(db, input)),
    findInboxThread: (input) =>
      withActiveDatabase((db) => findInboxThreadImpl(db, input)),
    findInboxThreadBySlug: (input) =>
      withActiveDatabase((db) => findInboxThreadBySlugImpl(db, input)),
    findInboxThreadBySubject: (input) =>
      withActiveDatabase((db) => findInboxThreadBySubjectImpl(db, input)),
    findInboxThreadForSubject: (input) =>
      withActiveDatabase((db) => findInboxThreadForSubjectImpl(db, input)),
    listInboxCandidates: (input) =>
      withActiveDatabase((db) => listInboxCandidatesImpl(db, input)),
    listInboxContextCandidates: (input) =>
      withActiveDatabase((db) => listInboxContextCandidatesImpl(db, input)),
    listInboxMessages: (input) =>
      withActiveDatabase((db) => listInboxMessagesImpl(db, input)),
    markInboxThreadRead: (input) =>
      withActiveDatabase((db) => markInboxThreadReadImpl(db, input)),
    resolveInboxSubject: (input) =>
      withActiveDatabase((db) => resolveInboxSubjectImpl(db, input)),
    saveAnnouncementInquiry: (input) =>
      withActiveDatabase((db) => saveAnnouncementInquiryImpl(db, input)),
  }) satisfies InboxRepositoryContract;
