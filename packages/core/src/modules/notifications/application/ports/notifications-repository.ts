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
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

import type { NotificationError } from "../notification-errors";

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
  }) => Effect.Effect<NoticeOutboxEvent[], NotificationError>;
  readonly completeOutboxEvent: (
    id: string
  ) => Effect.Effect<void, NotificationError>;
  readonly createNotification: (
    input: PendingNotification
  ) => Effect.Effect<NotificationRow, NotificationError>;
  readonly enqueueNotice: (input: {
    availableAt: Date;
    payload: NoticeOutboxPayload;
  }) => Effect.Effect<{ id: string }, NotificationError, TransactionService>;
  readonly failedCount: Effect.Effect<number, NotificationError>;
  readonly listNotifications: (input: {
    limit?: number;
    status?: NotificationStatus | null;
    unreadOnly?: boolean;
    userId?: string | null;
  }) => Effect.Effect<NotificationRow[], NotificationError>;
  readonly markAllRead: (input: {
    userId: string;
    now: Date;
  }) => Effect.Effect<number, NotificationError>;
  readonly recordDelivery: (input: {
    error?: string | null;
    id: string;
    now: Date;
    status: Extract<NotificationStatus, "failed" | "sent">;
  }) => Effect.Effect<NotificationRow, NotificationError>;
  readonly retryNotification: (input: {
    actorId: string;
    actorRole: string;
    id: string;
    now: Date;
  }) => Effect.Effect<NotificationRow, NotificationError>;
  readonly unreadCount: (input: {
    userId: string;
  }) => Effect.Effect<number, NotificationError>;
  readonly listInboxCandidates: (input: {
    userId: string;
  }) => Effect.Effect<InboxThreadCandidateRecord[], NotificationError>;
  readonly findInboxThread: (input: {
    threadSlug: string;
    userId: string;
  }) => Effect.Effect<InboxThreadCandidateRecord | null, NotificationError>;
  readonly markInboxThreadRead: (input: {
    now: Date;
    threadId: string;
    userId: string;
  }) => Effect.Effect<void, NotificationError>;
  readonly listInboxMessages: (input: {
    threadId: string;
  }) => Effect.Effect<InboxMessageRecord[], NotificationError>;
  readonly resolveInboxSubject: (input: {
    actorId: string;
    now?: Date;
    purpose?: "inbox" | "inquiry";
    subjectId: string | null;
    subjectSlug: string | null;
    subjectType: string;
  }) => Effect.Effect<InboxSubjectResolution, NotificationError>;
  readonly listInboxContextCandidates: (input: {
    actorId: string;
  }) => Effect.Effect<InboxContextCandidate[], NotificationError>;
  readonly findInboxThreadBySubject: (input: {
    audienceId: string;
    subjectId: string;
    subjectType: string;
    userId: string;
  }) => Effect.Effect<
    { slug: string; status: string } | null,
    NotificationError
  >;
  readonly createInboxThread: (input: {
    actorId: string;
    audience: InboxAudience;
    now: Date;
    subjectId: string;
    subjectSlug: string;
    subjectType: string;
    title: string;
  }) => Effect.Effect<{ slug: string }, NotificationError>;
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
    NotificationError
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
    NotificationError
  >;
  readonly findInboxAttachment: (input: {
    fileId: string;
    threadId: string;
  }) => Effect.Effect<
    { fileName: string; storageKey: string } | null,
    NotificationError
  >;
  readonly listStudentNotifications: (input: {
    userId: string;
  }) => Effect.Effect<StudentNotificationRecord[], NotificationError>;
  readonly markStudentNotificationRead: (input: {
    noticeId: string;
    now: Date;
    userId: string;
  }) => Effect.Effect<
    { changed: boolean; notification: StudentNotificationRecord },
    NotificationError
  >;
  readonly markStudentNotificationsRead: (input: {
    noticeIds?: readonly string[];
    now: Date;
    userId: string;
  }) => Effect.Effect<number, NotificationError>;
  readonly resolveNoticeRecordHref: (input: {
    actorId: string;
    subjectSlug: string | null;
    subjectType: string | null;
  }) => Effect.Effect<string | null, NotificationError>;
}

export class NotificationsRepository extends Context.Service<
  NotificationsRepository,
  NotificationsRepositoryContract
>()("catalyst-v2/notifications/NotificationsRepository") {}
