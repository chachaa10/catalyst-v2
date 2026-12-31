import { Context } from "effect";

import type { RepositoryEffect } from "./repository-effect";

export type EmailQueueJobStatus =
  | "pending"
  | "processing"
  | "retry"
  | "completed"
  | "failed";

export interface EmailQueueJobRecord {
  readonly attempts: number;
  readonly completedAt: Date | null;
  readonly createdAt: Date;
  readonly id: bigint;
  readonly idempotencyKey: string | null;
  readonly lastError: string | null;
  readonly leaseExpiresAt: Date | null;
  readonly nextAttemptAt: Date | null;
  readonly payload: unknown;
  readonly status: EmailQueueJobStatus;
  readonly subjectId: bigint;
  readonly subjectSlug: string | null;
  readonly subjectType: string;
}

export interface EmailQueueClaimInput {
  readonly dailyLimit: number;
  readonly excludeSubjectTypes?: readonly string[] | undefined;
  readonly leaseExpiresAt: Date;
  readonly limit: number;
  readonly maxAttempts: number;
  readonly now: Date;
  readonly subjectId?: bigint | undefined;
  readonly subjectTypes?: readonly string[] | undefined;
}

export interface EmailQueueOutcomeInput {
  readonly jobId: bigint;
  readonly lastError?: string | null | undefined;
  readonly leaseExpiresAt: Date;
  readonly nextAttemptAt?: Date | null | undefined;
  readonly now: Date;
  readonly releaseLease?: boolean | undefined;
  readonly status: "completed" | "failed" | "retry";
}

export interface EmailQueueReleaseInput {
  readonly ids: readonly bigint[];
  readonly leaseExpiresAt: Date;
  readonly now: Date;
}

export interface EmailQueueRepositoryContract {
  readonly health: {
    readonly lock: RepositoryEffect<void>;
    readonly open: RepositoryEffect<readonly string[]>;
    readonly save: (
      open: readonly string[],
      alerts: readonly { code: string; title: string }[]
    ) => RepositoryEffect<void>;
    readonly backupFailure: RepositoryEffect<string | null>;
    readonly repeated: RepositoryEffect<boolean | null>;
    readonly database: RepositoryEffect<string>;
    readonly storageBytes: RepositoryEffect<string>;
    readonly backup: RepositoryEffect<string | null>;
    readonly queued: RepositoryEffect<number>;
    readonly failed: RepositoryEffect<number>;
    readonly processing: (now: Date) => RepositoryEffect<string>;
    readonly email: (now: Date) => RepositoryEffect<string | null>;
    readonly used: (now: Date) => RepositoryEffect<number | null>;
  };
  readonly prepareInterviewReminder: (
    job: EmailQueueJobRecord,
    now: Date
  ) => RepositoryEffect<string | null>;
  readonly acquireLock: RepositoryEffect<void>;
  readonly claimDueJobs: (
    input: EmailQueueClaimInput
  ) => RepositoryEffect<EmailQueueJobRecord[]>;
  readonly recordOutcome: (
    input: EmailQueueOutcomeInput
  ) => RepositoryEffect<void>;
  readonly releaseClaimed: (
    input: EmailQueueReleaseInput
  ) => RepositoryEffect<void>;
  readonly resolveDailyLimit: (override?: number) => RepositoryEffect<number>;
  readonly setDailyLimit: (limit: number) => RepositoryEffect<number>;
}

export class EmailQueueRepository extends Context.Service<
  EmailQueueRepository,
  EmailQueueRepositoryContract
>()("catalyst-v2/notifications/EmailQueueRepository") {}
