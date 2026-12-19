import type {
  InboxAttachmentMetaInput,
  InboxAudience,
  InboxContextCandidate,
  InboxMessageRecord,
  InboxSubjectResolution,
  InboxThreadCandidateRecord,
} from "@core/modules/notifications/domain/inbox-types";
import type {
  NotificationRow,
  NotificationStatus,
  NoticeOutboxPayload,
} from "@core/modules/notifications/domain/notification";
import type { StudentNotificationRecord } from "@core/modules/notifications/domain/student-notices-types";
import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface NoticeOutboxEvent {
  id: string;
  payload: NoticeOutboxPayload;
}

export interface PendingNotification {
  recipientEmail: string;
  relatedId: string | null;
  relatedType: string | null;
  template: string;
  userId: string;
  variables: Record<string, string>;
}

export interface NotificationsRepositoryContract {
  readonly claimOutboxEvents: (input: {
    limit: number;
    now: Date;
  }) => Effect.Effect<NoticeOutboxEvent[], AppError>;
  readonly completeOutboxEvent: (id: string) => Effect.Effect<void, AppError>;
  readonly createNotification: (
    input: PendingNotification
  ) => Effect.Effect<NotificationRow, AppError>;
  readonly enqueueNotice: (input: {
    availableAt: Date;
    payload: NoticeOutboxPayload;
  }) => Effect.Effect<{ id: string }, AppError>;
  readonly failedCount: Effect.Effect<number, AppError>;
  readonly listNotifications: (input: {
    limit?: number;
    status?: NotificationStatus | null;
    unreadOnly?: boolean;
    userId?: string | null;
  }) => Effect.Effect<NotificationRow[], AppError>;
  readonly markAllRead: (input: {
    userId: string;
    now: Date;
  }) => Effect.Effect<number, AppError>;
  readonly recordDelivery: (input: {
    error?: string | null;
    id: string;
    now: Date;
    status: Extract<NotificationStatus, "failed" | "sent">;
  }) => Effect.Effect<NotificationRow, AppError>;
  readonly retryNotification: (input: {
    actorId: string;
    actorRole: string;
    id: string;
    now: Date;
  }) => Effect.Effect<NotificationRow, AppError>;
  readonly unreadCount: (input: {
    userId: string;
  }) => Effect.Effect<number, AppError>;
  readonly listInboxCandidates: (input: {
    userId: string;
  }) => Effect.Effect<InboxThreadCandidateRecord[], AppError>;
  readonly findInboxThread: (input: {
    threadSlug: string;
    userId: string;
  }) => Effect.Effect<InboxThreadCandidateRecord | null, AppError>;
  readonly markInboxThreadRead: (input: {
    now: Date;
    threadId: string;
    userId: string;
  }) => Effect.Effect<void, AppError>;
  readonly listInboxMessages: (input: {
    threadId: string;
  }) => Effect.Effect<InboxMessageRecord[], AppError>;
  readonly resolveInboxSubject: (input: {
    actorId: string;
    now?: Date;
    purpose?: "inbox" | "inquiry";
    subjectId: string | null;
    subjectSlug: string | null;
    subjectType: string;
  }) => Effect.Effect<InboxSubjectResolution, AppError>;
  readonly listInboxContextCandidates: (input: {
    actorId: string;
  }) => Effect.Effect<InboxContextCandidate[], AppError>;
  readonly findInboxThreadBySubject: (input: {
    audienceId: string;
    subjectId: string;
    subjectType: string;
    userId: string;
  }) => Effect.Effect<{ slug: string; status: string } | null, AppError>;
  readonly createInboxThread: (input: {
    actorId: string;
    audience: InboxAudience;
    now: Date;
    subjectId: string;
    subjectSlug: string;
    subjectType: string;
    title: string;
  }) => Effect.Effect<{ slug: string }, AppError>;
  readonly saveAnnouncementInquiry: (input: {
    actorId: string;
    audience: InboxAudience;
    body: string;
    messageSlug: string;
    now: Date;
    subjectId: string;
    subjectSlug: string;
    title: string;
  }) => Effect.Effect<
    { created: boolean; message: InboxMessageRecord; slug: string },
    AppError
  >;
  readonly createInboxMessage: (input: {
    actorId: string;
    attachments: InboxAttachmentMetaInput[];
    body: string;
    now: Date;
    slug: string;
    threadId: string;
  }) => Effect.Effect<
    { duplicate: boolean; message: InboxMessageRecord },
    AppError
  >;
  readonly findInboxAttachment: (input: {
    fileId: string;
    threadId: string;
  }) => Effect.Effect<{ fileName: string; storageKey: string } | null, AppError>;
  readonly listStudentNotifications: (input: {
    userId: string;
  }) => Effect.Effect<StudentNotificationRecord[], AppError>;
  readonly markStudentNotificationRead: (input: {
    noticeId: string;
    now: Date;
    userId: string;
  }) => Effect.Effect<
    { changed: boolean; notification: StudentNotificationRecord },
    AppError
  >;
  readonly markStudentNotificationsRead: (input: {
    noticeIds?: readonly string[];
    now: Date;
    userId: string;
  }) => Effect.Effect<number, AppError>;
  readonly resolveNoticeRecordHref: (input: {
    actorId: string;
    subjectSlug: string | null;
    subjectType: string | null;
  }) => Effect.Effect<string | null, AppError>;
}

export class NotificationsRepository extends Context.Service<
  NotificationsRepository,
  NotificationsRepositoryContract
>()("catalyst-v2/notifications/NotificationsRepository") {}
