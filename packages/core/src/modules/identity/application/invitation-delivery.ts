import { createHash, createHmac } from "node:crypto";

import { invitationTtlHours } from "@core/modules/identity/domain/staff";
import {
  EmailQueue,
  emailOutcomeLastError,
  emailQueueRetryDecision,
} from "@core/modules/notifications/email-queue.public";
import type {
  EmailQueueJobRecord,
  EmailQueueServiceContract,
} from "@core/modules/notifications/email-queue.public";
import { emailMaxAttempts } from "@core/shared/email-queue";
import { DateTime, Effect } from "effect";

import { identityDatabaseError } from "./identity-errors";
import { InvitationDeliveryRepository } from "./ports/invitation-delivery-repository";
import type { InvitationDeliveryRepositoryContract } from "./ports/invitation-delivery-repository";
import { inIdentityTransaction } from "./transaction";

type Outcome = "accepted" | "transient" | "quota" | "uncertain" | "failed";

interface InvitationClaimInput {
  dailyLimit?: number;
  limit: number;
  maxAttempts: number;
  now: Date;
  subjectId?: bigint;
  subjectTypes: readonly string[];
}

interface DispatchInput {
  secret: string;
  dailyLimit?: number;
  now?: Date;
  email?: string | undefined;
  send: (message: {
    email: string;
    token: string;
    expiresAt: Date;
    idempotencyKey: string;
  }) => Effect.Effect<Outcome>;
}

const reason = "could_not_create_the_invitation";

const activationSubjectTypes = ["activation"] as const;

const queueFailure = (cause: unknown) => identityDatabaseError(reason, cause);

const asDate = (ms: number) => DateTime.toDate(DateTime.makeUnsafe(ms));

const markFailed = (
  queue: EmailQueueServiceContract,
  job: EmailQueueJobRecord,
  leaseExpiresAt: Date,
  now: Date,
  lastError: string
) =>
  queue
    .recordOutcome({
      jobId: job.id,
      lastError,
      leaseExpiresAt,
      now,
      status: "failed",
    })
    .pipe(Effect.mapError(queueFailure));

const invitationMessageOf = (
  repository: InvitationDeliveryRepositoryContract,
  job: EmailQueueJobRecord,
  now: Date,
  secret: string,
  leaseExpiresAt: Date
) =>
  Effect.gen(function* prepareInvitation() {
    const user = yield* repository.findEligibleRecipient(job.subjectId);

    if (!user) {
      return { failure: "ineligible" as const, ready: null };
    }

    const idempotencyKey = `activation-${String(job.id)}`;

    const token = createHmac("sha256", secret)
      .update(`${idempotencyKey}:${user.email}`)
      .digest("base64url");

    const invitationTokenHash = createHash("sha256")
      .update(token)
      .digest("hex");

    const expiresAt =
      user.invitationTokenExpiresAt ??
      asDate(now.getTime() + invitationTtlHours * 3_600_000);

    if (
      expiresAt <= now ||
      (user.invitationTokenHash !== null &&
        user.invitationTokenHash !== invitationTokenHash)
    ) {
      return { failure: "reissue" as const, ready: null };
    }

    yield* repository.storeToken({
      userId: job.subjectId,
      email: user.email,
      hash: invitationTokenHash,
      expiresAt,
    });

    return {
      failure: null,
      ready: {
        attempts: job.attempts,
        jobId: job.id,
        leaseExpiresAt,
        message: { email: user.email, expiresAt, idempotencyKey, token },
        provisionalToken:
          user.invitationTokenHash === null &&
          user.invitationTokenExpiresAt === null
            ? { userId: job.subjectId, hash: invitationTokenHash }
            : null,
      },
    };
  });

const prepareClaimedJob = (
  job: EmailQueueJobRecord,
  now: Date,
  secret: string,
  queue: EmailQueueServiceContract,
  repository: InvitationDeliveryRepositoryContract
) =>
  Effect.gen(function* prepareClaimedJobEffect() {
    const { leaseExpiresAt } = job;

    if (leaseExpiresAt === null) {
      return null;
    }

    const prepared = yield* invitationMessageOf(
      repository,
      job,
      now,
      secret,
      leaseExpiresAt
    );

    if (prepared.failure !== null) {
      yield* markFailed(queue, job, leaseExpiresAt, now, prepared.failure);

      return null;
    }

    return prepared.ready;
  });

const claimInvitation = (
  input: DispatchInput,
  now: Date,
  queue: EmailQueueServiceContract,
  repository: InvitationDeliveryRepositoryContract
) =>
  Effect.gen(function* claimInvitationEffect() {
    const target: { subjectId?: bigint } | null =
      input.email === undefined
        ? {}
        : yield* repository.findSubject(input.email);

    if (target === null) {
      return null;
    }

    const claimInput: InvitationClaimInput = {
      limit: 1,
      maxAttempts: emailMaxAttempts,
      now,
      subjectTypes: activationSubjectTypes,
    };

    if (input.dailyLimit !== undefined) {
      claimInput.dailyLimit = input.dailyLimit;
    }

    if (target.subjectId !== undefined) {
      claimInput.subjectId = target.subjectId;
    }

    const jobs = yield* queue
      .claimDueJobs(claimInput)
      .pipe(Effect.mapError(queueFailure));

    const [job] = jobs;

    if (job === undefined) {
      return null;
    }

    return yield* prepareClaimedJob(job, now, input.secret, queue, repository);
  });

const recordInvitationOutcome = (
  queue: EmailQueueServiceContract,
  input: {
    attempts: number;
    jobId: bigint;
    leaseExpiresAt: Date;
    now: Date;
    outcome: Outcome;
  }
) => {
  const decision = emailQueueRetryDecision({
    attempt: input.attempts,
    maxAttempts: emailMaxAttempts,
    now: input.now,
    outcome: input.outcome,
    retryClass: "invitation",
  });

  return queue
    .recordOutcome({
      jobId: input.jobId,
      lastError: emailOutcomeLastError(input.outcome),
      leaseExpiresAt: input.leaseExpiresAt,
      nextAttemptAt: decision.nextAttemptAt,
      now: input.now,
      releaseLease: input.outcome === "accepted",
      status: decision.status,
    })
    .pipe(Effect.mapError(queueFailure));
};

export const dispatchInvitation = Effect.fn("identity.dispatchInvitation")(
  function* dispatchInvitation(input: DispatchInput) {
    if (!input.secret) {
      return "failed" as const;
    }

    const queue = yield* EmailQueue;
    const repository = yield* InvitationDeliveryRepository;
    const now = input.now ?? (yield* DateTime.nowAsDate);

    const claim = yield* inIdentityTransaction(
      reason,
      claimInvitation(input, now, queue, repository)
    );

    if (claim === null) {
      return "idle" as const;
    }

    const outcome = yield* input.send(claim.message);

    yield* inIdentityTransaction(
      reason,
      Effect.gen(function* finishDispatch() {
        if (outcome === "quota" && claim.provisionalToken !== null) {
          yield* queue.acquireLock.pipe(Effect.mapError(queueFailure));
          yield* repository.clearRefusedToken({
            ...claim.provisionalToken,
            jobId: claim.jobId,
            leaseExpiresAt: claim.leaseExpiresAt,
            email: claim.message.email,
            expiresAt: claim.message.expiresAt,
          });
        }

        yield* recordInvitationOutcome(queue, {
          attempts: claim.attempts,
          jobId: claim.jobId,
          leaseExpiresAt: claim.leaseExpiresAt,
          now,
          outcome,
        });
      })
    );

    return outcome;
  }
);
