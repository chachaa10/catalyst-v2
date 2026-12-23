import { Context } from "effect";

import type { RepositoryEffect } from "./repository-effect";

export interface NoticeDeliveryJob {
  readonly attempts: number;
  readonly body: string;
  readonly id: string;
  readonly idempotencyKey: string;
  readonly leaseExpiresAt: Date;
  readonly recipientEmail: string;
  readonly subject: string;
}

export interface NoticeDeliveryOutcome {
  readonly error?: string | null;
  readonly id: string;
  readonly leaseExpiresAt: Date;
  readonly nextAttemptAt?: Date | null;
  readonly now: Date;
  readonly releaseLease?: boolean;
  readonly status: "completed" | "failed" | "retry";
}

export interface NoticeRelayRepositoryContract {
  readonly claimDueJobs: (input: {
    dailyLimit?: number;
    leaseExpiresAt: Date;
    limit: number;
    now: Date;
  }) => RepositoryEffect<NoticeDeliveryJob[]>;
  readonly recordJobOutcome: (
    input: NoticeDeliveryOutcome
  ) => RepositoryEffect<void>;
  readonly releaseClaimed: (input: {
    ids: readonly string[];
    leaseExpiresAt: Date;
    now: Date;
  }) => RepositoryEffect<void>;
}

export class NoticeRelayRepository extends Context.Service<
  NoticeRelayRepository,
  NoticeRelayRepositoryContract
>()("catalyst-v2/notifications/NoticeRelayRepository") {}
