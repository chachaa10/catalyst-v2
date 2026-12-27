import { noticeRetryDelayMinutesFor } from "@core/modules/notifications/domain/notification";
import {
  emailDispatchLeaseMs,
  emailQuotaPauseMs,
} from "@core/shared/email-queue";
import { Context, DateTime, Effect } from "effect";

import type {
  EmailQueueJobRecord,
  EmailQueueOutcomeInput,
  EmailQueueReleaseInput,
  EmailQueueRepositoryContract,
} from "./ports/email-queue-repository";
import { EmailQueueRepository } from "./ports/email-queue-repository";
import type { RepositoryEffect } from "./ports/repository-effect";

export type EmailDeliveryOutcome =
  | "accepted"
  | "transient"
  | "quota"
  | "uncertain"
  | "failed";

export type EmailRetryClass = "invitation" | "notice";

export interface EmailQueueServiceContract {
  readonly prepareInterviewReminder: EmailQueueRepositoryContract["prepareInterviewReminder"];
  readonly acquireLock: RepositoryEffect<void>;
  readonly claimDueJobs: (input: {
    readonly dailyLimit?: number | undefined;
    readonly excludeSubjectTypes?: readonly string[] | undefined;
    readonly leaseMs?: number | undefined;
    readonly limit: number;
    readonly maxAttempts: number;
    readonly now: Date;
    readonly subjectId?: bigint | undefined;
    readonly subjectTypes?: readonly string[] | undefined;
  }) => RepositoryEffect<EmailQueueJobRecord[]>;
  readonly recordOutcome: (
    input: EmailQueueOutcomeInput
  ) => RepositoryEffect<void>;
  readonly releaseClaimed: (
    input: EmailQueueReleaseInput
  ) => RepositoryEffect<void>;
  readonly resolveDailyLimit: (override?: number) => RepositoryEffect<number>;
}

export class EmailQueue extends Context.Service<
  EmailQueue,
  EmailQueueServiceContract
>()("catalyst-v2/notifications/EmailQueue") {}

const dateFromMs = (ms: number) => DateTime.toDate(DateTime.makeUnsafe(ms));

const retryDelayMs = (input: {
  readonly attempt: number;
  readonly outcome: EmailDeliveryOutcome;
  readonly retryClass: EmailRetryClass;
}) => {
  if (input.outcome === "quota") {
    return emailQuotaPauseMs;
  }

  if (input.retryClass === "notice") {
    return noticeRetryDelayMinutesFor(input.attempt) * 60_000;
  }

  return 60_000 * 2 ** Math.max(0, input.attempt - 1);
};

export const emailQueueRetryDecision = (input: {
  readonly attempt: number;
  readonly maxAttempts: number;
  readonly now: Date;
  readonly outcome: EmailDeliveryOutcome;
  readonly retryClass: EmailRetryClass;
}) => {
  if (input.outcome === "accepted") {
    return {
      nextAttemptAt: null,
      status: "completed" as const,
    };
  }

  const retryable = input.outcome === "quota" || input.outcome === "transient";

  if (!retryable || input.attempt >= input.maxAttempts) {
    return {
      nextAttemptAt: null,
      status: "failed" as const,
    };
  }

  return {
    nextAttemptAt: dateFromMs(
      input.now.getTime() +
        retryDelayMs({
          attempt: input.attempt,
          outcome: input.outcome,
          retryClass: input.retryClass,
        })
    ),
    status: "retry" as const,
  };
};

export const emailOutcomeLastError = (outcome: EmailDeliveryOutcome) => {
  if (outcome === "accepted") {
    return null;
  }

  return outcome;
};

interface EmailQueueClaimDraft {
  dailyLimit: number;
  excludeSubjectTypes?: readonly string[];
  leaseExpiresAt: Date;
  limit: number;
  maxAttempts: number;
  now: Date;
  subjectId?: bigint;
  subjectTypes?: readonly string[];
}

const positiveLimit = (limit: number) => Math.max(1, Math.floor(limit));

export const createEmailQueue = (repository: EmailQueueRepositoryContract) =>
  ({
    prepareInterviewReminder: repository.prepareInterviewReminder,
    acquireLock: repository.acquireLock,
    claimDueJobs: (input) =>
      Effect.gen(function* claimDueJobsEffect() {
        const dailyLimit = yield* repository.resolveDailyLimit(
          input.dailyLimit
        );

        const leaseExpiresAt = dateFromMs(
          input.now.getTime() + (input.leaseMs ?? emailDispatchLeaseMs)
        );

        const claimInput: EmailQueueClaimDraft = {
          dailyLimit,
          leaseExpiresAt,
          limit: positiveLimit(input.limit),
          maxAttempts: input.maxAttempts,
          now: input.now,
        };

        if (input.excludeSubjectTypes !== undefined) {
          claimInput.excludeSubjectTypes = input.excludeSubjectTypes;
        }

        if (input.subjectTypes !== undefined) {
          claimInput.subjectTypes = input.subjectTypes;
        }

        if (input.subjectId !== undefined) {
          claimInput.subjectId = input.subjectId;
        }

        return yield* repository.claimDueJobs(claimInput);
      }),
    recordOutcome: (input) => repository.recordOutcome(input),
    releaseClaimed: (input) => repository.releaseClaimed(input),
    resolveDailyLimit: (override) => repository.resolveDailyLimit(override),
  }) satisfies EmailQueueServiceContract;

export const createEmailQueueFromContext = Effect.gen(function* emailQueue() {
  const repository = yield* EmailQueueRepository;

  return EmailQueue.of(createEmailQueue(repository));
});
