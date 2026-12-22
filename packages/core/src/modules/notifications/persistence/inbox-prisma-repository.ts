import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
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
  InboxSubjectResolution,
  InboxThreadCandidateRecord,
} from "@core/modules/notifications/domain/inbox-types";
import { toBigIntId } from "@core/shared/keys";
import { liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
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
  AND?: IdentityWhere[];
  id?: bigint;
  slug?: string;
}

interface ResolveInboxSubjectInput {
  actorId: string;
  now?: Date;
  purpose?: "inbox" | "inquiry";
  subjectId: string | null;
  subjectSlug: string | null;
  subjectType: string;
}

type InboxSubjectResolver = (
  db: DatabaseClient,
  actorId: bigint,
  identity: IdentityWhere,
  input: ResolveInboxSubjectInput
) => Promise<Result.Result<InboxSubjectResolution, RowDecodeError>>;

const identityWhere = (
  subjectId: string | null,
  subjectSlug: string | null
) => {
  const slug = subjectSlug?.trim() ?? "";
  const id = subjectId === null ? null : toBigIntId(subjectId);

  if (slug.length > 0 && id !== null) {
    return { AND: [{ slug }, { id }] };
  }

  if (slug.length > 0) {
    return { slug };
  }

  if (id !== null) {
    return { id };
  }

  return null;
};

const enrollmentFactsFor = async (db: DatabaseClient, studentId: bigint) =>
  await db.enrollment.findMany({
    select: {
      programId: true,
      sectionId: true,
      termId: true,
      yearLevel: true,
    },
    where: { status: "enrolled", studentId },
  });

const announcementVisibleToStudent = async (
  db: DatabaseClient,
  input: {
    actorId: bigint;
    announcement: {
      programId: bigint | null;
      scopeType: string;
      sectionId: bigint | null;
      termId: bigint | null;
      yearLevel: number | null;
    };
  }
) => {
  const enrollments = await enrollmentFactsFor(db, input.actorId);

  return enrollments.some((enrollment) =>
    announcementMatchesEnrollment(input.announcement, enrollment)
  );
};

const unauthorized = () =>
  ({ authorized: false }) satisfies InboxSubjectResolution;

const nowOrCurrent = (now: Date | undefined) => now ?? new Date();

const threadParticipantSelect = {
  participantRole: true,
  userId: true,
  user: { select: { email: true, name: true, role: true } },
} as const;

const threadMessageSummarySelect = {
  body: true,
  createdAt: true,
  sender: { select: { name: true } },
  senderId: true,
} as const;

const threadCoreSelect = {
  createdAt: true,
  id: true,
  slug: true,
  status: true,
  subjectId: true,
  subjectSlug: true,
  subjectType: true,
  threadMessages: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: threadMessageSummarySelect,
    take: 1,
  },
  threadParticipants: { select: threadParticipantSelect },
  title: true,
  updatedAt: true,
} satisfies Prisma.CommunicationThreadSelect;

const messageSelect = {
  body: true,
  createdAt: true,
  id: true,
  sender: { select: { name: true, role: true } },
  senderId: true,
  slug: true,
  threadMessageFiles: {
    orderBy: { createdAt: "asc" },
    select: {
      file: {
        select: {
          mimeType: true,
          originalFilename: true,
          sizeBytes: true,
          slug: true,
        },
      },
    },
  },
} as const;

const messageCheckSelect = {
  body: true,
  createdAt: true,
  id: true,
  sender: { select: { name: true, role: true } },
  senderId: true,
  slug: true,
  threadId: true,
  threadMessageFiles: {
    orderBy: { createdAt: "asc" },
    select: {
      file: {
        select: {
          mimeType: true,
          originalFilename: true,
          sizeBytes: true,
          slug: true,
        },
      },
    },
  },
} as const;

const unreadCountFor = async (
  db: Pick<Database, "threadMessage">,
  input: { lastReadAt: Date | null; threadId: bigint; userId: bigint }
) => {
  const where: Prisma.ThreadMessageWhereInput = {
    senderId: { not: input.userId },
    threadId: input.threadId,
  };

  if (input.lastReadAt !== null) {
    where.createdAt = { gt: input.lastReadAt };
  }

  return await db.threadMessage.count({ where });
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
        await db.threadParticipant.findMany({
          orderBy: { joinedAt: "desc" },
          select: { lastReadAt: true, thread: { select: threadCoreSelect } },
          where: { userId },
        })
    );

    const results = yield* dbCall(
      "read_conversations",
      async () =>
        await Promise.all(
          rows.map(async (row) =>
            inboxThreadCandidateOf(
              row.thread,
              row.lastReadAt,
              await unreadCountFor(db, {
                lastReadAt: row.lastReadAt,
                threadId: row.thread.id,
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
        await db.threadParticipant.findFirst({
          select: { lastReadAt: true, thread: { select: threadCoreSelect } },
          where: { thread: { slug: input.threadSlug }, userId },
        })
    );

    if (row === null) {
      return null;
    }

    const unreadCount = yield* dbCall(
      "read_conversation",
      async () =>
        await unreadCountFor(db, {
          lastReadAt: row.lastReadAt,
          threadId: row.thread.id,
          userId,
        })
    );

    return yield* decode(
      "read_conversation",
      inboxThreadCandidateOf(row.thread, row.lastReadAt, unreadCount)
    );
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

      await db.$executeRaw`
        UPDATE "thread_participants"
        SET "last_read_at" = GREATEST(
          COALESCE("last_read_at", ${input.now}::timestamptz),
          ${input.now}::timestamptz
        )
        WHERE "thread_id" = ${threadId} AND "user_id" = ${userId}
      `;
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
        await db.threadMessage.findMany({
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: messageSelect,
          where: { threadId },
        })
    );

    return yield* decode(
      "read_messages",
      Result.all(rows.map(inboxMessageRecordOf))
    );
  });

const resolveInboxSubjectByType = {
  internship_application: async (db, actorId, identity) => {
    const application = await db.application.findFirst({
      select: {
        id: true,
        posting: {
          select: {
            company: {
              select: {
                employerUser: {
                  select: { id: true, name: true, role: true },
                },
                registeredName: true,
              },
            },
            positionTitle: true,
          },
        },
        slug: true,
      },
      where: { ...identity, studentId: actorId },
    });

    if (application === null) {
      return Result.succeed(unauthorized());
    }

    return Result.map(
      inboxAudienceOf(application.posting.company.employerUser),
      (audience) =>
        inboxApplicationSubject({
          applicationId: String(application.id),
          applicationSlug: application.slug,
          audience,
          companyName: application.posting.company.registeredName,
          positionTitle: application.posting.positionTitle,
        })
    );
  },
  external_placement_request: async (db, actorId, identity) => {
    const request = await db.externalPlacementRequest.findFirst({
      select: {
        company: { select: { registeredName: true } },
        id: true,
        placement: {
          select: {
            adviser: {
              select: { id: true, name: true, role: true },
            },
          },
        },
        positionTitle: true,
        reviewedByAdviser: {
          select: { id: true, name: true, role: true },
        },
        slug: true,
      },
      where: { ...identity, studentId: actorId },
    });

    if (request === null) {
      return Result.succeed(unauthorized());
    }

    return Result.map(
      inboxAudienceOf(request.placement?.adviser ?? request.reviewedByAdviser),
      (audience) =>
        inboxExternalPlacementSubject({
          audience,
          companyName: request.company.registeredName,
          positionTitle: request.positionTitle,
          requestId: String(request.id),
          requestSlug: request.slug,
        })
    );
  },
  weekly_report: async (db, actorId, identity) => {
    const report = await db.weeklyReport.findFirst({
      select: {
        id: true,
        placement: {
          select: {
            adviser: {
              select: { id: true, name: true, role: true },
            },
            company: { select: { registeredName: true } },
          },
        },
        slug: true,
        weekStartDate: true,
      },
      where: { ...identity, studentId: actorId },
    });

    if (report === null) {
      return Result.succeed(unauthorized());
    }

    return Result.map(inboxAudienceOf(report.placement.adviser), (audience) =>
      inboxWeeklyReportSubject({
        audience,
        companyName: report.placement.company.registeredName,
        reportId: String(report.id),
        reportSlug: report.slug,
        weekStartDate: report.weekStartDate,
      })
    );
  },
  time_record: async (db, actorId, identity) => {
    const record = await db.timeRecord.findFirst({
      select: {
        id: true,
        placement: {
          select: {
            adviser: {
              select: { id: true, name: true, role: true },
            },
            company: { select: { registeredName: true } },
          },
        },
        slug: true,
        workDate: true,
      },
      where: { ...identity, studentId: actorId },
    });

    if (record === null) {
      return Result.succeed(unauthorized());
    }

    return Result.map(inboxAudienceOf(record.placement.adviser), (audience) =>
      inboxTimeRecordSubject({
        audience,
        companyName: record.placement.company.registeredName,
        recordId: String(record.id),
        recordSlug: record.slug,
        workDate: record.workDate,
      })
    );
  },
  document_submission: async (db, actorId, identity) => {
    const submission = await db.documentSubmission.findFirst({
      select: {
        id: true,
        placement: {
          select: {
            adviser: {
              select: { id: true, name: true, role: true },
            },
            company: { select: { registeredName: true } },
          },
        },
        requirement: { select: { name: true } },
        slug: true,
      },
      where: {
        ...identity,
        OR: [{ studentId: actorId }, { placement: { studentId: actorId } }],
      },
    });

    if (submission === null) {
      return Result.succeed(unauthorized());
    }

    return Result.map(
      inboxAudienceOf(submission.placement.adviser),
      (audience) =>
        inboxDocumentSubmissionSubject({
          audience,
          companyName: submission.placement.company.registeredName,
          requirementName: submission.requirement.name,
          submissionId: String(submission.id),
          submissionSlug: submission.slug,
        })
    );
  },
  placement_request: async (db, actorId, identity) => {
    const request = await db.placementChangeRequest.findFirst({
      select: {
        id: true,
        placement: {
          select: {
            adviser: {
              select: { id: true, name: true, role: true },
            },
            company: { select: { registeredName: true } },
            studentId: true,
          },
        },
        requestType: true,
        requestedById: true,
        slug: true,
      },
      where: {
        ...identity,
        OR: [{ placement: { studentId: actorId } }, { requestedById: actorId }],
      },
    });

    if (
      request === null ||
      (request.placement.studentId !== actorId &&
        request.requestedById !== actorId)
    ) {
      return Result.succeed(unauthorized());
    }

    return Result.map(inboxAudienceOf(request.placement.adviser), (audience) =>
      inboxPlacementRequestSubject({
        audience,
        companyName: request.placement.company.registeredName,
        requestId: String(request.id),
        requestSlug: request.slug,
        requestType: request.requestType,
      })
    );
  },
  account_correction: async (db, actorId, identity) => {
    const request = await db.accountCorrectionRequest.findFirst({
      select: {
        id: true,
        requesterId: true,
        reviewer: {
          select: { id: true, name: true, role: true },
        },
        slug: true,
        targetUserId: true,
      },
      where: {
        ...identity,
        OR: [{ requesterId: actorId }, { targetUserId: actorId }],
      },
    });

    if (request === null) {
      return Result.succeed(unauthorized());
    }

    return Result.map(inboxAudienceOf(request.reviewer), (audience) =>
      inboxAccountCorrectionSubject({
        audience,
        requestId: String(request.id),
        requestSlug: request.slug,
      })
    );
  },
  company_complaint: async (db, actorId, identity) => {
    const complaint = await db.companyComplaint.findFirst({
      select: {
        assignedManager: {
          select: { id: true, name: true, role: true },
        },
        id: true,
        slug: true,
        subject: true,
      },
      where: { ...identity, complainantId: actorId },
    });

    if (complaint === null) {
      return Result.succeed(unauthorized());
    }

    return Result.map(inboxAudienceOf(complaint.assignedManager), (audience) =>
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

    const announcement = await db.announcement.findFirst({
      select: {
        archivedAt: true,
        author: { select: { id: true, name: true, role: true } },
        id: true,
        programId: true,
        publishAt: true,
        scopeType: true,
        sectionId: true,
        slug: true,
        status: true,
        termId: true,
        title: true,
        yearLevel: true,
      },
      where: identity,
    });

    if (announcement === null) {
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

    const visible = await announcementVisibleToStudent(db, {
      actorId,
      announcement,
    });

    if (!visible) {
      return Result.succeed(unauthorized());
    }

    return Result.map(inboxAudienceOf(announcement.author), (audience) =>
      inboxAnnouncementSubject({
        announcementId: String(announcement.id),
        announcementSlug: announcement.slug,
        audience,
        authorName: announcement.author.name,
        title: announcement.title,
      })
    );
  },
} satisfies Record<string, InboxSubjectResolver>;

const inboxSubjectResolvers = new Map<string, InboxSubjectResolver>(
  Object.entries(resolveInboxSubjectByType)
);

const resolveInboxSubjectImpl = (
  db: DatabaseClient,
  input: ResolveInboxSubjectInput
) =>
  Effect.gen(function* resolveInboxSubjectEffect() {
    const result = yield* dbCall("check_conversation_record", async () => {
      const actorId = toBigIntId(input.actorId);

      if (actorId === null) {
        return Result.succeed(unauthorized());
      }

      const identity = identityWhere(input.subjectId, input.subjectSlug);

      if (identity === null) {
        return Result.succeed(unauthorized());
      }

      const resolve = inboxSubjectResolvers.get(input.subjectType);

      if (resolve === undefined) {
        return Result.succeed(unauthorized());
      }

      return await resolve(db, actorId, identity, input);
    });

    return yield* decode("check_conversation_record", result);
  });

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

      const [
        externalRequests,
        reports,
        requests,
        submissions,
        corrections,
        complaints,
      ] = await Promise.all([
        db.externalPlacementRequest.findMany({
          orderBy: { updatedAt: "desc" },
          select: { id: true, slug: true },
          take: 3,
          where: {
            status: { notIn: ["draft", "rejected", "withdrawn"] },
            studentId: actorId,
          },
        }),
        db.weeklyReport.findMany({
          orderBy: { weekStartDate: "desc" },
          select: { id: true, slug: true },
          take: 3,
          where: { studentId: actorId },
        }),
        db.placementChangeRequest.findMany({
          orderBy: { createdAt: "desc" },
          select: { id: true, slug: true },
          take: 3,
          where: {
            OR: [
              { placement: { studentId: actorId } },
              { requestedById: actorId },
            ],
          },
        }),
        db.documentSubmission.findMany({
          orderBy: { updatedAt: "desc" },
          select: { id: true, slug: true },
          take: 3,
          where: {
            OR: [{ placement: { studentId: actorId } }, { studentId: actorId }],
          },
        }),
        db.accountCorrectionRequest.findMany({
          orderBy: { createdAt: "desc" },
          select: { id: true, slug: true },
          take: 3,
          where: {
            OR: [{ requesterId: actorId }, { targetUserId: actorId }],
          },
        }),
        db.companyComplaint.findMany({
          orderBy: { createdAt: "desc" },
          select: { id: true, slug: true },
          take: 3,
          where: { complainantId: actorId },
        }),
      ]);

      return [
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

      const thread = await db.communicationThread.findFirst({
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { slug: true, status: true },
        where: {
          AND: [
            {
              subjectId,
              subjectType: subjectType.value,
            },
            { threadParticipants: { some: { userId } } },
            ...(input.subjectType === "announcement"
              ? []
              : [{ threadParticipants: { some: { userId: audienceId } } }]),
          ],
        },
      });

      return thread === null
        ? null
        : { slug: thread.slug, status: thread.status };
    },
  });

const createInboxThreadImpl = (
  db: DatabaseClient,
  input: {
    actorId: string;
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

        const thread = await tx.communicationThread.create({
          data: {
            createdById: actorId,
            slug: `inbox-${randomUUID()}`,
            status: "open",
            subjectId,
            subjectSlug: input.subjectSlug,
            subjectType: subjectType.value,
            threadParticipants: {
              create: [
                {
                  lastReadAt: input.now,
                  participantRole: "student",
                  userId: actorId,
                },
                {
                  lastReadAt: null,
                  participantRole: inboxParticipantRoleFor(input.audience.role),
                  userId: audienceId,
                },
              ],
            },
            title: input.title,
          },
          select: { slug: true },
        });

        const auditEvents: AuditInput[] = [
          {
            action: "inbox.thread.start",
            actorId: input.actorId,
            actorRole: "student",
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

const createInboxMessageFiles = async (
  tx: DatabaseClient,
  actorId: bigint,
  attachments: readonly InboxAttachmentMetaInput[]
) => {
  const files = await Promise.all(
    attachments.map(
      async (attachment) =>
        await tx.file.create({
          data: {
            checksumSha256: attachment.checksumSha256,
            mimeType: attachment.mimeType.trim().toLowerCase(),
            originalFilename: attachment.fileName,
            scanStatus: "pending",
            sizeBytes: BigInt(attachment.sizeBytes),
            slug: randomUUID(),
            storageKey: attachment.storageKey,
            uploadedById: actorId,
            visibility: "private",
          },
          select: { id: true },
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
}) =>
  ({
    body: input.body,
    createdAt: input.now,
    senderId: input.actorId,
    slug: input.slug,
    threadId: input.threadId,
  }) satisfies Prisma.ThreadMessageUncheckedCreateInput;

const createInboxMessageInTransaction = async (
  tx: DatabaseClient,
  input: {
    actorId: string;
    attachments: InboxAttachmentMetaInput[];
    body: string;
    now: Date;
    slug: string;
    threadId: string;
  }
) => {
  const actorId = requireBigInt(input.actorId, "student_record_missing");

  const threadId = requireBigInt(input.threadId, "conversation_missing");

  const thread = await tx.communicationThread.findFirst({
    select: { id: true, status: true },
    where: {
      id: threadId,
      threadParticipants: { some: { userId: actorId } },
    },
  });

  if (thread === null) {
    throw notificationNotFoundError("conversation");
  }

  if (thread.status !== "open") {
    throw notificationConflictError("conversation_closed");
  }

  const lockKey = `inbox-message:${input.slug}`;

  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('catalyst-inbox-message'), hashtext(${lockKey}))`;

  const existing = await tx.threadMessage.findUnique({
    select: messageCheckSelect,
    where: { slug: input.slug },
  });

  if (existing !== null) {
    if (existing.threadId === thread.id && existing.senderId === actorId) {
      return {
        auditEvents: [],
        duplicate: true,
        message: inboxMessageRecordOf(existing),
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

  const inserted = await tx.threadMessage.createMany({
    data: [
      {
        body: data.body,
        createdAt: data.createdAt,
        senderId: data.senderId,
        slug: data.slug,
        threadId: data.threadId,
      },
    ],
    skipDuplicates: true,
  });

  const created = await tx.threadMessage.findUniqueOrThrow({
    select: messageCheckSelect,
    where: { slug: input.slug },
  });

  if (inserted.count === 0) {
    if (created.threadId !== thread.id || created.senderId !== actorId) {
      throw notificationConflictError("message_save_conflict");
    }

    return {
      auditEvents: [],
      duplicate: true,
      message: inboxMessageRecordOf(created),
    };
  }

  const fileIds = await createInboxMessageFiles(tx, actorId, input.attachments);

  if (fileIds.length > 0) {
    await tx.threadMessageFile.createMany({
      data: fileIds.map((fileId) => ({ fileId, messageId: created.id })),
    });
  }

  await tx.communicationThread.update({
    data: { updatedAt: input.now },
    select: { id: true },
    where: { id: thread.id },
  });

  const auditEvents: AuditInput[] = [
    {
      action: "inbox.message.send",
      actorId: input.actorId,
      actorRole: "student",
      metadata: { attachmentCount: input.attachments.length },
      outcome: "done",
      targetId: created.slug,
      targetType: "thread_message",
    },
  ];

  return {
    auditEvents,
    duplicate: false,
    message: inboxMessageRecordOf(created),
  };
};

const createInboxMessageImpl = (
  db: DatabaseClient,
  input: {
    actorId: string;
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

type InquiryMessageRow = Parameters<typeof inboxMessageRecordOf>[0] & {
  readonly threadId: bigint;
};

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
      message: inboxMessageRecordOf(input.message),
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

  await tx.threadParticipant.upsert({
    create: {
      lastReadAt: null,
      participantRole: inboxParticipantRoleFor(inquiry.audience.role),
      threadId: existingThread.id,
      userId: audienceId,
    },
    select: { id: true },
    update: {},
    where: {
      threadId_userId: {
        threadId: existingThread.id,
        userId: audienceId,
      },
    },
  });

  const created = await tx.threadMessage.create({
    data: {
      body: inquiry.body,
      createdAt: inquiry.now,
      senderId: actorId,
      slug: inquiry.messageSlug,
      threadId: existingThread.id,
    },
    select: messageSelect,
  });

  await tx.communicationThread.update({
    data: { updatedAt: inquiry.now },
    select: { id: true },
    where: { id: existingThread.id },
  });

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
    message: inboxMessageRecordOf(created),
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

  const thread = await tx.communicationThread.create({
    data: {
      createdById: actorId,
      slug: `inbox-${randomUUID()}`,
      status: "open",
      subjectId,
      subjectSlug: inquiry.subjectSlug,
      subjectType: "announcement",
      threadParticipants: {
        create: [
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
        ],
      },
      title: inquiry.title,
    },
    select: { id: true, slug: true },
  });

  const created = await tx.threadMessage.create({
    data: {
      body: inquiry.body,
      createdAt: inquiry.now,
      senderId: actorId,
      slug: inquiry.messageSlug,
      threadId: thread.id,
    },
    select: messageSelect,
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
    message: inboxMessageRecordOf(created),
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

          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('catalyst-announcement-inquiry'), hashtext(${lockKey}))`;

          const existingThread = await tx.communicationThread.findFirst({
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            select: { id: true, slug: true, status: true },
            where: {
              subjectId,
              subjectType: "announcement",
              threadParticipants: { some: { userId: actorId } },
            },
          });

          const existingMessage = await tx.threadMessage.findUnique({
            select: messageCheckSelect,
            where: { slug: inquiry.messageSlug },
          });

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

      const fileWhere =
        numericFileId === null
          ? { slug: input.fileId }
          : { OR: [{ id: numericFileId }, { slug: input.fileId }] };

      const link = await db.threadMessageFile.findFirst({
        select: {
          file: {
            select: {
              originalFilename: true,
              scanStatus: true,
              storageKey: true,
            },
          },
        },
        where: {
          file: fileWhere,
          message: { threadId },
        },
      });

      if (link === null || link.file.scanStatus === "infected") {
        return null;
      }

      return {
        fileName: link.file.originalFilename,
        storageKey: link.file.storageKey,
      };
    },
  });

export const createPrismaInboxRepository = () =>
  ({
    createInboxMessage: (input) =>
      withActiveDatabase((db) => createInboxMessageImpl(db, input)),
    createInboxThread: (input) =>
      withActiveDatabase((db) => createInboxThreadImpl(db, input)),
    findInboxAttachment: (input) =>
      withActiveDatabase((db) => findInboxAttachmentImpl(db, input)),
    findInboxThread: (input) =>
      withActiveDatabase((db) => findInboxThreadImpl(db, input)),
    findInboxThreadBySubject: (input) =>
      withActiveDatabase((db) => findInboxThreadBySubjectImpl(db, input)),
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
