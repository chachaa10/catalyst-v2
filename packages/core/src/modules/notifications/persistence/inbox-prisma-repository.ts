import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type {
  ParticipantRole,
  Prisma,
  ThreadSubjectType,
} from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type { NotificationsRepository } from "@core/modules/notifications/application/ports/notifications-repository";
import {
  formatInboxDate,
  inboxCategoryForSubject,
  threadClosedReason,
} from "@core/modules/notifications/domain/inbox-types";
import type {
  InboxAttachmentMetaInput,
  InboxAudience,
  InboxContextCandidate,
  InboxMessageRecord,
  InboxSubjectResolution,
  InboxThreadCandidateRecord,
} from "@core/modules/notifications/domain/inbox-types";
import {
  AppError,
  conflictError as appConflictError,
  databaseError,
  notFoundError as appNotFoundError,
  validationError as appValidationError,
} from "@core/shared/errors";
import { toBigIntId } from "@core/shared/keys";
import { Effect } from "effect";

type NotificationsRepositoryShape = Parameters<
  typeof NotificationsRepository.of
>[0];

type InboxRepositoryContract = Pick<
  NotificationsRepositoryShape,
  | "createInboxMessage"
  | "createInboxThread"
  | "findInboxAttachment"
  | "findInboxThread"
  | "findInboxThreadBySubject"
  | "listInboxCandidates"
  | "listInboxContextCandidates"
  | "listInboxMessages"
  | "markInboxThreadRead"
  | "resolveInboxSubject"
  | "saveAnnouncementInquiry"
>;

const failWith = (error: AppError) =>
  new Error(error.message, { cause: error });

const conflictError = (message: string) => failWith(appConflictError(message));

const notFoundError = (message: string) => failWith(appNotFoundError(message));

const validationError = (message: string) =>
  failWith(appValidationError(message));

const asAppError = (cause: unknown, fallback: string) => {
  if (cause instanceof Error && cause.cause instanceof AppError) {
    return cause.cause;
  }

  if (cause instanceof AppError) {
    return cause;
  }

  const detail = cause instanceof Error ? cause.message : "";

  return databaseError(detail.length > 0 ? `${fallback} ${detail}` : fallback);
};

const requireBigInt = (value: string, message: string) => {
  const parsed = toBigIntId(value);

  if (parsed === null) {
    throw validationError(message);
  }

  return parsed;
};

const iso = (value: Date) => value.toISOString();

const isoOrNull = (value: Date | null) =>
  value === null ? null : value.toISOString();

interface IdentityWhere {
  AND?: IdentityWhere[];
  id?: bigint;
  slug?: string;
}

const identityWhere = (
  subjectId: string | null,
  subjectSlug: string | null
): IdentityWhere | null => {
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

const audienceOf = (
  user: { id: bigint; name: string | null; role: string } | null
): InboxAudience | null =>
  user === null
    ? null
    : {
        name: user.name ?? "Staff member",
        role: user.role,
        userId: String(user.id),
      };

interface EnrollmentFacts {
  programId: bigint;
  sectionId: bigint | null;
  termId: bigint;
  yearLevel: number;
}

const enrollmentFactsFor = async (db: Database, studentId: bigint) =>
  await db.enrollment.findMany({
    select: {
      programId: true,
      sectionId: true,
      termId: true,
      yearLevel: true,
    },
    where: { status: "enrolled", studentId },
  });

const announcementMatchesEnrollment = (
  record: {
    programId: bigint | null;
    scopeType: string;
    sectionId: bigint | null;
    termId: bigint | null;
    yearLevel: number | null;
  },
  enrollment: EnrollmentFacts
) => {
  if (record.scopeType === "system_wide") {
    return true;
  }

  if (record.scopeType === "term") {
    return record.termId === enrollment.termId;
  }

  if (record.scopeType === "section") {
    return (
      record.sectionId !== null && record.sectionId === enrollment.sectionId
    );
  }

  if (record.scopeType === "year_level") {
    return (
      record.programId === enrollment.programId &&
      record.yearLevel === enrollment.yearLevel &&
      (record.termId === null || record.termId === enrollment.termId)
    );
  }

  return (
    record.programId === enrollment.programId &&
    (record.termId === null || record.termId === enrollment.termId)
  );
};

const announcementVisibleToStudent = async (
  db: Database,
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

const participantRoleFor = (role: string): ParticipantRole => {
  if (role === "adviser") {
    return "adviser";
  }

  if (role === "admin") {
    return "admin";
  }

  if (role === "company_manager") {
    return "company_manager";
  }

  if (role === "employer") {
    return "employer";
  }

  return "reviewer";
};

const requestTypeLabel = (value: string) => {
  switch (value) {
    case "cancellation":
      return "Cancellation";
    case "termination":
      return "Termination";
    case "transfer":
      return "Transfer";
    case "detail_correction":
      return "Detail correction";
    default:
      return "Placement";
  }
};

const unauthorized = (): InboxSubjectResolution => ({ authorized: false });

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
} as const;

interface ThreadRowLike {
  createdAt: Date;
  id: bigint;
  slug: string;
  status: string;
  subjectId: bigint;
  subjectSlug: string | null;
  subjectType: string;
  threadMessages: {
    body: string;
    createdAt: Date;
    sender: { name: string };
    senderId: bigint;
  }[];
  threadParticipants: {
    participantRole: string | null;
    userId: bigint;
    user: { email: string; name: string; role: string };
  }[];
  title: string | null;
  updatedAt: Date;
}

const candidateOf = (
  thread: ThreadRowLike,
  lastReadAt: Date | null,
  unreadCount: number
): InboxThreadCandidateRecord => {
  const lastMessage = thread.threadMessages[0];

  return {
    createdAt: iso(thread.createdAt),
    id: String(thread.id),
    lastMessage:
      lastMessage === undefined
        ? null
        : {
            body: lastMessage.body,
            createdAt: iso(lastMessage.createdAt),
            senderId: String(lastMessage.senderId),
            senderName: lastMessage.sender.name,
          },
    lastReadAt: isoOrNull(lastReadAt),
    participants: thread.threadParticipants.map((participant) => ({
      email: participant.user.email,
      name: participant.user.name,
      participantRole: participant.participantRole,
      role: participant.user.role,
      userId: String(participant.userId),
    })),
    slug: thread.slug,
    status: thread.status,
    subjectId: String(thread.subjectId),
    subjectSlug: thread.subjectSlug,
    subjectType: thread.subjectType,
    title: thread.title,
    unreadCount,
    updatedAt: iso(thread.updatedAt),
  };
};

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

interface MessageRowLike {
  body: string;
  createdAt: Date;
  id: bigint;
  sender: { name: string; role: string };
  senderId: bigint;
  slug: string;
  threadMessageFiles: {
    file: {
      mimeType: string;
      originalFilename: string;
      sizeBytes: bigint;
      slug: string;
    };
  }[];
}

const messageViewOf = (row: MessageRowLike): InboxMessageRecord => ({
  attachments: row.threadMessageFiles.map((link) => ({
    fileName: link.file.originalFilename,
    id: link.file.slug,
    mimeType: link.file.mimeType,
    sizeBytes: Number(link.file.sizeBytes),
  })),
  body: row.body,
  createdAt: iso(row.createdAt),
  id: String(row.id),
  senderId: String(row.senderId),
  senderName: row.sender.name,
  senderRole: row.sender.role,
  slug: row.slug,
});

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
  db: Database,
  input: { userId: string }
) =>
  Effect.tryPromise({
    catch: (cause) =>
      asAppError(cause, "Could not read the conversations."),
    try: async () => {
      const userId = toBigIntId(input.userId);

      if (userId === null) {
        return [] satisfies InboxThreadCandidateRecord[];
      }

      const rows = await db.threadParticipant.findMany({
        orderBy: { joinedAt: "desc" },
        select: { lastReadAt: true, thread: { select: threadCoreSelect } },
        where: { userId },
      });

      return await Promise.all(
        rows.map(async (row) =>
          candidateOf(
            row.thread,
            row.lastReadAt,
            await unreadCountFor(db, {
              lastReadAt: row.lastReadAt,
              threadId: row.thread.id,
              userId,
            })
          )
        )
      );
    },
  });

const findInboxThreadImpl = (
  db: Database,
  input: { threadSlug: string; userId: string }
) =>
  Effect.tryPromise({
    catch: (cause) =>
      asAppError(cause, "Could not read the conversation."),
    try: async () => {
      const userId = toBigIntId(input.userId);

      if (userId === null) {
        return null;
      }

      const row = await db.threadParticipant.findFirst({
        select: { lastReadAt: true, thread: { select: threadCoreSelect } },
        where: { thread: { slug: input.threadSlug }, userId },
      });

      if (row === null) {
        return null;
      }

      return candidateOf(
        row.thread,
        row.lastReadAt,
        await unreadCountFor(db, {
          lastReadAt: row.lastReadAt,
          threadId: row.thread.id,
          userId,
        })
      );
    },
  });

const markInboxThreadReadImpl = (
  db: Database,
  input: { now: Date; threadId: string; userId: string }
) =>
  Effect.tryPromise({
    catch: (cause) =>
      asAppError(cause, "Could not mark the conversation as read."),
    try: async () => {
      const threadId = toBigIntId(input.threadId);
      const userId = toBigIntId(input.userId);

      if (threadId === null || userId === null) {
        return;
      }

      await db.threadParticipant.updateMany({
        data: { lastReadAt: input.now },
        where: { threadId, userId },
      });
    },
  }).pipe(Effect.asVoid);

const listInboxMessagesImpl = (
  db: Database,
  input: { threadId: string }
) =>
  Effect.tryPromise({
    catch: (cause) =>
      asAppError(cause, "Could not read the messages."),
    try: async () => {
      const threadId = toBigIntId(input.threadId);

      if (threadId === null) {
        return [] satisfies InboxMessageRecord[];
      }

      const rows = await db.threadMessage.findMany({
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: messageSelect,
        where: { threadId },
      });

      return rows.map(messageViewOf);
    },
  });

const resolveInboxSubjectImpl = (
  db: Database,
  input: {
    actorId: string;
    now?: Date;
    purpose?: "inbox" | "inquiry";
    subjectId: string | null;
    subjectSlug: string | null;
    subjectType: string;
  }
) =>
  Effect.tryPromise({
    catch: (cause) =>
      asAppError(cause, "Could not check the record for this conversation."),
    try: async () => {
      const actorId = toBigIntId(input.actorId);

      if (actorId === null) {
        return unauthorized();
      }

      const identity = identityWhere(input.subjectId, input.subjectSlug);

      if (identity === null) {
        return unauthorized();
      }

      switch (input.subjectType) {
        case "internship_application": {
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
            return unauthorized();
          }

          const companyName = application.posting.company.registeredName;
          const title = application.posting.positionTitle;

          return {
            audience: audienceOf(
              application.posting.company.employerUser
            ),
            authorized: true,
            category: "applications",
            contextLabel: `${companyName} · ${title}`,
            recordHref: `/student/applications/${application.slug}`,
            subjectId: String(application.id),
            subjectSlug: application.slug,
            threadTitle: `Application · ${title}`,
          } satisfies InboxSubjectResolution;
        }

        case "external_placement_request": {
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
            return unauthorized();
          }

          const companyName = request.company.registeredName;

          return {
            audience: audienceOf(
              request.placement?.adviser ?? request.reviewedByAdviser
            ),
            authorized: true,
            category: "applications",
            contextLabel: `${companyName} · ${request.positionTitle}`,
            recordHref: `/student/external/${request.slug}`,
            subjectId: String(request.id),
            subjectSlug: request.slug,
            threadTitle: `External internship · ${companyName}`,
          } satisfies InboxSubjectResolution;
        }

        case "weekly_report": {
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
            return unauthorized();
          }

          const weekLabel = formatInboxDate(report.weekStartDate);

          return {
            audience: audienceOf(report.placement.adviser),
            authorized: true,
            category: "ojt",
            contextLabel: `${report.placement.company.registeredName} · Weekly report week of ${weekLabel}`,
            recordHref: "/student/war",
            subjectId: String(report.id),
            subjectSlug: report.slug,
            threadTitle: `Weekly report review · Week of ${weekLabel}`,
          } satisfies InboxSubjectResolution;
        }

        case "time_record": {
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
            return unauthorized();
          }

          const dateLabel = formatInboxDate(record.workDate);

          return {
            audience: audienceOf(record.placement.adviser),
            authorized: true,
            category: "ojt",
            contextLabel: `${record.placement.company.registeredName} · Time record ${dateLabel}`,
            recordHref: "/student/time-records",
            subjectId: String(record.id),
            subjectSlug: record.slug,
            threadTitle: `Time record question · ${dateLabel}`,
          } satisfies InboxSubjectResolution;
        }

        case "document_submission": {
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
            return unauthorized();
          }

          const companyName = submission.placement.company.registeredName;
          const requirementName = submission.requirement.name;

          return {
            audience: audienceOf(submission.placement.adviser),
            authorized: true,
            category: "ojt",
            contextLabel: `${companyName} · ${requirementName}`,
            recordHref: "/student/requirements",
            subjectId: String(submission.id),
            subjectSlug: submission.slug,
            threadTitle: `Document review · ${requirementName}`,
          } satisfies InboxSubjectResolution;
        }

        case "placement_request": {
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
              OR: [
                { placement: { studentId: actorId } },
                { requestedById: actorId },
              ],
            },
          });

          if (
            request === null ||
            (request.placement.studentId !== actorId &&
              request.requestedById !== actorId)
          ) {
            return unauthorized();
          }

          const label = requestTypeLabel(request.requestType);
          const companyName = request.placement.company.registeredName;

          return {
            audience: audienceOf(request.placement.adviser),
            authorized: true,
            category: "ojt",
            contextLabel: `${companyName} · ${label} request`,
            recordHref: "/student/requests",
            subjectId: String(request.id),
            subjectSlug: request.slug,
            threadTitle: `${label} request`,
          } satisfies InboxSubjectResolution;
        }

        case "account_correction": {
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
            return unauthorized();
          }

          return {
            audience: audienceOf(request.reviewer),
            authorized: true,
            category: "support",
            contextLabel: `Account correction · ${request.slug}`,
            recordHref: "/student/requests",
            subjectId: String(request.id),
            subjectSlug: request.slug,
            threadTitle: "Account correction",
          } satisfies InboxSubjectResolution;
        }

        case "company_complaint": {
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
            return unauthorized();
          }

          return {
            audience: audienceOf(complaint.assignedManager),
            authorized: true,
            category: "support",
            contextLabel: `Concern · ${complaint.subject}`,
            recordHref: `/student/concerns/${complaint.slug}`,
            subjectId: String(complaint.id),
            subjectSlug: complaint.slug,
            threadTitle: "Concern follow-up",
          } satisfies InboxSubjectResolution;
        }

        case "announcement": {
          const now = input.now ?? new Date();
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
            return unauthorized();
          }

          const archived =
            announcement.status === "archived" ||
            announcement.archivedAt !== null;
          const available =
            announcement.status === "published" ||
            announcement.status === "archived";

          if (
            !available ||
            announcement.publishAt.getTime() > now.getTime() ||
            (input.purpose === "inquiry" && archived)
          ) {
            return unauthorized();
          }

          const visible = await announcementVisibleToStudent(db, {
            actorId,
            announcement,
          });

          if (!visible) {
            return unauthorized();
          }

          return {
            audience: audienceOf(announcement.author),
            authorized: true,
            category: "support",
            contextLabel: `Announcement · ${announcement.author.name}`,
            recordHref: `/student/announcements/${encodeURIComponent(announcement.slug)}`,
            subjectId: String(announcement.id),
            subjectSlug: announcement.slug,
            threadTitle: announcement.title,
          } satisfies InboxSubjectResolution;
        }

        default: {
          return unauthorized();
        }
      }
    },
  });

const listInboxContextCandidatesImpl = (
  db: Database,
  input: { actorId: string }
) =>
  Effect.tryPromise({
    catch: (cause) =>
      asAppError(cause, "Could not read your records for conversations."),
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
            OR: [
              { placement: { studentId: actorId } },
              { studentId: actorId },
            ],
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
      ].filter((candidate) => inboxCategoryForSubject(candidate.subjectType) !== null);
    },
  });

const findInboxThreadBySubjectImpl = (
  db: Database,
  input: {
    audienceId: string;
    subjectId: string;
    subjectType: string;
    userId: string;
  }
) =>
  Effect.tryPromise({
    catch: (cause) =>
      asAppError(cause, "Could not check for an existing conversation."),
    try: async () => {
      const subjectId = toBigIntId(input.subjectId);
      const userId = toBigIntId(input.userId);
      const audienceId = toBigIntId(input.audienceId);

      if (subjectId === null || userId === null || audienceId === null) {
        return null;
      }

      const thread = await db.communicationThread.findFirst({
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { slug: true, status: true },
        where: {
          AND: [
            {
              subjectId,
              subjectType: input.subjectType as ThreadSubjectType,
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
  db: Database,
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
    catch: (cause) =>
      asAppError(cause, "Could not start the conversation."),
    try: async () =>
      await db.$transaction(async (tx) => {
        const actorId = requireBigInt(
          input.actorId,
          "The student record is missing."
        );
        const audienceId = requireBigInt(
          input.audience.userId,
          "The staff record is missing."
        );
        const subjectId = requireBigInt(
          input.subjectId,
          "The record is missing."
        );
        const thread = await tx.communicationThread.create({
          data: {
            createdById: actorId,
            slug: `inbox-${randomUUID()}`,
            status: "open",
            subjectId,
            subjectSlug: input.subjectSlug,
            subjectType: input.subjectType as ThreadSubjectType,
            threadParticipants: {
              create: [
                {
                  lastReadAt: input.now,
                  participantRole: "student",
                  userId: actorId,
                },
                {
                  lastReadAt: null,
                  participantRole: participantRoleFor(input.audience.role),
                  userId: audienceId,
                },
              ],
            },
            title: input.title,
          },
          select: { slug: true },
        });

        await appendAuditRow(tx, {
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
        });

        return { slug: thread.slug };
      }),
  });

const createInboxMessageImpl = (
  db: Database,
  input: {
    actorId: string;
    attachments: InboxAttachmentMetaInput[];
    body: string;
    now: Date;
    slug: string;
    threadId: string;
  }
) =>
  Effect.tryPromise({
    catch: (cause) =>
      asAppError(cause, "Could not send the message."),
    try: async () =>
      await db.$transaction(async (tx) => {
        const actorId = requireBigInt(
          input.actorId,
          "The student record is missing."
        );
        const threadId = requireBigInt(
          input.threadId,
          "The conversation is missing."
        );
        const thread = await tx.communicationThread.findFirst({
          select: { id: true, status: true },
          where: {
            id: threadId,
            threadParticipants: { some: { userId: actorId } },
          },
        });

        if (thread === null) {
          throw notFoundError("The conversation is not available.");
        }

        if (thread.status !== "open") {
          throw conflictError(
            "This conversation is closed and read-only. Ask your adviser or the school office to reopen it or start a new request."
          );
        }

        const existing = await tx.threadMessage.findUnique({
          select: messageCheckSelect,
          where: { slug: input.slug },
        });

        if (existing !== null) {
          if (
            existing.threadId === thread.id &&
            existing.senderId === actorId
          ) {
            return {
              duplicate: true,
              message: messageViewOf(existing),
            };
          }

          throw conflictError(
            "This message could not be saved. Reload the conversation and try again."
          );
        }

        const fileIds: bigint[] = [];

        for (const attachment of input.attachments) {
          const file = await tx.file.create({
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
          });

          fileIds.push(file.id);
        }

        const created = await tx.threadMessage.create({
          data: {
            body: input.body,
            createdAt: input.now,
            senderId: actorId,
            slug: input.slug,
            threadId: thread.id,
            ...(fileIds.length > 0
              ? {
                  threadMessageFiles: {
                    create: fileIds.map((fileId) => ({ fileId })),
                  },
                }
              : {}),
          },
          select: messageSelect,
        });

        await tx.communicationThread.update({
          data: { updatedAt: input.now },
          select: { id: true },
          where: { id: thread.id },
        });

        await appendAuditRow(tx, {
          action: "inbox.message.send",
          actorId: input.actorId,
          actorRole: "student",
          metadata: { attachmentCount: input.attachments.length },
          outcome: "done",
          targetId: created.slug,
          targetType: "thread_message",
        });

        return {
          duplicate: false,
          message: messageViewOf(created),
        };
      }),
  });

const saveAnnouncementInquiryImpl = (
  db: Database,
  input: {
    actorId: string;
    audience: InboxAudience;
    body: string;
    messageSlug: string;
    now: Date;
    subjectId: string;
    subjectSlug: string;
    title: string;
  }
) =>
  Effect.tryPromise({
    catch: (cause) =>
      asAppError(cause, "Could not send the question."),
    try: async () =>
      await db.$transaction(async (tx) => {
        const actorId = requireBigInt(
          input.actorId,
          "The student record is missing."
        );
        const audienceId = requireBigInt(
          input.audience.userId,
          "The staff record is missing."
        );
        const subjectId = requireBigInt(
          input.subjectId,
          "The announcement is missing."
        );
        const lockKey = `announcement-inquiry:${input.subjectId}:${input.actorId}`;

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
          where: { slug: input.messageSlug },
        });

        if (existingMessage !== null) {
          if (
            existingThread !== null &&
            existingMessage.threadId === existingThread.id &&
            existingMessage.senderId === actorId
          ) {
            return {
              created: false,
              message: messageViewOf(existingMessage),
              slug: existingThread.slug,
            };
          }

          throw conflictError(
            "This message could not be saved. Reload the conversation and try again."
          );
        }

        if (existingThread !== null) {
          if (existingThread.status !== "open") {
            throw conflictError(
              threadClosedReason(existingThread.status) ??
                "This conversation is closed and read-only. Ask your adviser or the school office to reopen it or start a new request."
            );
          }

          await tx.threadParticipant.upsert({
            create: {
              lastReadAt: null,
              participantRole: participantRoleFor(input.audience.role),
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
              body: input.body,
              createdAt: input.now,
              senderId: actorId,
              slug: input.messageSlug,
              threadId: existingThread.id,
            },
            select: messageSelect,
          });

          await tx.communicationThread.update({
            data: { updatedAt: input.now },
            select: { id: true },
            where: { id: existingThread.id },
          });

          await appendAuditRow(tx, {
            action: "inbox.message.send",
            actorId: input.actorId,
            actorRole: "student",
            metadata: { attachmentCount: 0 },
            outcome: "done",
            targetId: created.slug,
            targetType: "thread_message",
          });

          return {
            created: false,
            message: messageViewOf(created),
            slug: existingThread.slug,
          };
        }

        const thread = await tx.communicationThread.create({
          data: {
            createdById: actorId,
            slug: `inbox-${randomUUID()}`,
            status: "open",
            subjectId,
            subjectSlug: input.subjectSlug,
            subjectType: "announcement",
            threadParticipants: {
              create: [
                {
                  lastReadAt: input.now,
                  participantRole: "student",
                  userId: actorId,
                },
                {
                  lastReadAt: null,
                  participantRole: participantRoleFor(input.audience.role),
                  userId: audienceId,
                },
              ],
            },
            title: input.title,
          },
          select: { id: true, slug: true },
        });
        const created = await tx.threadMessage.create({
          data: {
            body: input.body,
            createdAt: input.now,
            senderId: actorId,
            slug: input.messageSlug,
            threadId: thread.id,
          },
          select: messageSelect,
        });

        await appendAuditRow(tx, {
          action: "inbox.thread.start",
          actorId: input.actorId,
          actorRole: "student",
          metadata: {
            audienceId: input.audience.userId,
            subjectSlug: input.subjectSlug,
            subjectType: "announcement",
          },
          outcome: "done",
          targetId: thread.slug,
          targetType: "communication_thread",
        });

        await appendAuditRow(tx, {
          action: "inbox.message.send",
          actorId: input.actorId,
          actorRole: "student",
          metadata: { attachmentCount: 0 },
          outcome: "done",
          targetId: created.slug,
          targetType: "thread_message",
        });

        return {
          created: true,
          message: messageViewOf(created),
          slug: thread.slug,
        };
      }),
  });

const findInboxAttachmentImpl = (
  db: Database,
  input: { fileId: string; threadId: string }
) =>
  Effect.tryPromise({
    catch: (cause) =>
      asAppError(cause, "Could not read the attached file."),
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

export const createPrismaInboxRepository = (
  db: Database
): InboxRepositoryContract => ({
  createInboxMessage: (input) => createInboxMessageImpl(db, input),
  createInboxThread: (input) => createInboxThreadImpl(db, input),
  findInboxAttachment: (input) => findInboxAttachmentImpl(db, input),
  findInboxThread: (input) => findInboxThreadImpl(db, input),
  findInboxThreadBySubject: (input) => findInboxThreadBySubjectImpl(db, input),
  listInboxCandidates: (input) => listInboxCandidatesImpl(db, input),
  listInboxContextCandidates: (input) =>
    listInboxContextCandidatesImpl(db, input),
  listInboxMessages: (input) => listInboxMessagesImpl(db, input),
  markInboxThreadRead: (input) => markInboxThreadReadImpl(db, input),
  resolveInboxSubject: (input) => resolveInboxSubjectImpl(db, input),
  saveAnnouncementInquiry: (input) => saveAnnouncementInquiryImpl(db, input),
});
