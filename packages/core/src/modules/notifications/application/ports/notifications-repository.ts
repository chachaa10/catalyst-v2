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

type RepositoryEffect<A, E = NotificationError> = Effect.Effect<
  A,
  E,
  TransactionService
>;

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
  }) => RepositoryEffect<NoticeOutboxEvent[]>;
  readonly completeOutboxEvent: (id: string) => RepositoryEffect<void>;
  readonly createNotification: (
    input: PendingNotification
  ) => RepositoryEffect<NotificationRow>;
  readonly enqueueNotice: (input: {
    availableAt: Date;
    payload: NoticeOutboxPayload;
  }) => RepositoryEffect<{ id: string }>;
  readonly failedCount: RepositoryEffect<number>;
  readonly listNotifications: (input: {
    limit?: number;
    status?: NotificationStatus | null;
    unreadOnly?: boolean;
    userId?: string | null;
  }) => RepositoryEffect<NotificationRow[]>;
  readonly markAllRead: (input: {
    userId: string;
    now: Date;
  }) => RepositoryEffect<number>;
  readonly recordDelivery: (input: {
    error?: string | null;
    id: string;
    now: Date;
    status: Extract<NotificationStatus, "failed" | "sent">;
  }) => RepositoryEffect<NotificationRow>;
  readonly retryNotification: (input: {
    actorId: string;
    actorRole: string;
    id: string;
    now: Date;
  }) => RepositoryEffect<NotificationRow>;
  readonly unreadCount: (input: { userId: string }) => RepositoryEffect<number>;
  readonly listInboxCandidates: (input: {
    userId: string;
  }) => RepositoryEffect<InboxThreadCandidateRecord[]>;
  readonly findInboxThread: (input: {
    threadSlug: string;
    userId: string;
  }) => RepositoryEffect<InboxThreadCandidateRecord | null>;
  readonly markInboxThreadRead: (input: {
    now: Date;
    threadId: string;
    userId: string;
  }) => RepositoryEffect<void>;
  readonly listInboxMessages: (input: {
    threadId: string;
  }) => RepositoryEffect<InboxMessageRecord[]>;
  readonly resolveInboxSubject: (input: {
    actorId: string;
    now?: Date;
    purpose?: "inbox" | "inquiry";
    subjectId: string | null;
    subjectSlug: string | null;
    subjectType: string;
  }) => RepositoryEffect<InboxSubjectResolution>;
  readonly listInboxContextCandidates: (input: {
    actorId: string;
  }) => RepositoryEffect<InboxContextCandidate[]>;
  readonly findInboxThreadBySubject: (input: {
    audienceId: string;
    subjectId: string;
    subjectType: string;
    userId: string;
  }) => RepositoryEffect<{ slug: string; status: string } | null>;
  readonly createInboxThread: (input: {
    actorId: string;
    audience: InboxAudience;
    now: Date;
    subjectId: string;
    subjectSlug: string;
    subjectType: string;
    title: string;
  }) => RepositoryEffect<{ slug: string }>;
  readonly saveAnnouncementInquiry: (input: {
    actorId: string;
    audience: InboxAudience;
    body: string;
    messageSlug: string;
    now: Date;
    subjectId: string;
    subjectSlug: string;
    title: string;
  }) => RepositoryEffect<{
    created: boolean;
    message: InboxMessageRecord;
    slug: string;
  }>;
  readonly createInboxMessage: (input: {
    actorId: string;
    attachments: InboxAttachmentMetaInput[];
    body: string;
    now: Date;
    slug: string;
    threadId: string;
  }) => RepositoryEffect<{
    duplicate: boolean;
    message: InboxMessageRecord;
  }>;
  readonly findInboxAttachment: (input: {
    fileId: string;
    threadId: string;
  }) => RepositoryEffect<{
    fileName: string;
    storageKey: string;
  } | null>;
  readonly listStudentNotifications: (input: {
    userId: string;
  }) => RepositoryEffect<StudentNotificationRecord[]>;
  readonly markStudentNotificationRead: (input: {
    noticeId: string;
    now: Date;
    userId: string;
  }) => RepositoryEffect<{
    changed: boolean;
    notification: StudentNotificationRecord;
  }>;
  readonly markStudentNotificationsRead: (input: {
    noticeIds?: readonly string[];
    now: Date;
    userId: string;
  }) => RepositoryEffect<number>;
  readonly resolveNoticeRecordHref: (input: {
    actorId: string;
    subjectSlug: string | null;
    subjectType: string | null;
  }) => RepositoryEffect<string | null>;
}

export class NotificationsRepository extends Context.Service<
  NotificationsRepository,
  NotificationsRepositoryContract
>()("catalyst-v2/notifications/NotificationsRepository") {}
