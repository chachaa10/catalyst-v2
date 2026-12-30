import type { AuditInput } from "@core/modules/audit/audit.public";
import type {
  NotificationRow,
  NotificationStatus,
  NoticeOutboxPayload,
} from "@core/modules/notifications/domain/notification";
import { Context } from "effect";

import type { RepositoryEffect } from "./repository-effect";

export interface NoticeOutboxEvent {
  id: string;
  payload: NoticeOutboxPayload;
}

export interface PendingNotification {
  sendEmail?: boolean;
  recipientEmail: string;
  relatedId: string | null;
  relatedType: string | null;
  template: string;
  userId: string;
  variables: Record<string, string>;
}

export interface RetryNoticeOutcome {
  readonly auditEvents: readonly AuditInput[];
  readonly notice: NotificationRow;
}

export interface TransactionalEmailJobInput {
  readonly availableAt?: Date;
  readonly idempotencyKey?: string;
  readonly subject: string;
  readonly subjectType: string;
  readonly text: string;
  readonly to: string;
  readonly userId?: string;
}

export interface NoticeOutboxRepositoryContract {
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
  readonly enqueueTransactionalEmail: (
    input: TransactionalEmailJobInput
  ) => RepositoryEffect<{ id: string }>;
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
  }) => RepositoryEffect<RetryNoticeOutcome>;
}

export class NoticeOutboxRepository extends Context.Service<
  NoticeOutboxRepository,
  NoticeOutboxRepositoryContract
>()("catalyst-v2/notifications/NoticeOutboxRepository") {}
