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
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { DateTime, Effect } from "effect";

import { identityDatabaseError } from "./identity-errors";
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

const databaseFailure = (cause: unknown) =>
  identityDatabaseError(reason, cause);

const queueFailure = (cause: unknown) => identityDatabaseError(reason, cause);

const asDate = (ms: number) => DateTime.toDate(DateTime.makeUnsafe(ms));

const resolveTargetSubject = (email: string | undefined) => {
  if (email === undefined) {
    return Effect.succeed<{ subjectId?: bigint }>({});
  }

  return withActiveDatabase((db) =>
    Effect.tryPromise({
      catch: databaseFailure,
      try: async () => {
        const target = await db.user.findUnique({
          where: { email },
          select: { id: true },
        });

        return target === null ? null : { subjectId: target.id };
      },
    })
  );
};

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
  db: DatabaseClient,
  job: EmailQueueJobRecord,
  now: Date,
  secret: string,
  leaseExpiresAt: Date
) =>
  Effect.gen(function* prepareInvitation() {
    const user = yield* Effect.tryPromise({
      catch: databaseFailure,
      try: async () =>
        await db.user.findFirst({
          where: {
            id: job.subjectId,
            archivedAt: null,
            banned: false,
            status: "pending_activation",
            role: { in: ["student", "adviser", "auditor"] },
            accounts: { none: {} },
          },
          select: {
            email: true,
            invitationTokenExpiresAt: true,
            invitationTokenHash: true,
          },
        }),
    });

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

    yield* Effect.tryPromise({
      catch: databaseFailure,
      try: async () => {
        await db.user.update({
          where: {
            id: job.subjectId,
            status: "pending_activation",
            email: user.email,
            banned: false,
            archivedAt: null,
          },
          data: {
            invitationTokenHash,
            invitationTokenExpiresAt: expiresAt,
          },
        });
      },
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
  queue: EmailQueueServiceContract
) =>
  Effect.gen(function* prepareClaimedJobEffect() {
    const { leaseExpiresAt } = job;

    if (leaseExpiresAt === null) {
      return null;
    }

    const prepared = yield* withActiveDatabase((db) =>
      invitationMessageOf(db, job, now, secret, leaseExpiresAt)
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
  queue: EmailQueueServiceContract
) =>
  Effect.gen(function* claimInvitationEffect() {
    const target = yield* resolveTargetSubject(input.email);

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

    return yield* prepareClaimedJob(job, now, input.secret, queue);
  });

const clearRefusedInvitation = (
  queue: EmailQueueServiceContract,
  input: {
    jobId: bigint;
    leaseExpiresAt: Date;
    userId: bigint;
    hash: string;
    email: string;
    expiresAt: Date;
  }
) =>
  Effect.gen(function* clearRefusedInvitationEffect() {
    yield* queue.acquireLock.pipe(Effect.mapError(queueFailure));

    yield* withActiveDatabase((db) =>
      Effect.tryPromise({
        catch: databaseFailure,
        try: async () => {
          const ownedJob = await db.job.findUnique({
            where: {
              id: input.jobId,
              leaseExpiresAt: input.leaseExpiresAt,
              status: "processing",
            },
            select: { id: true },
          });

          if (ownedJob === null) {
            return;
          }

          await db.user.updateMany({
            where: {
              id: input.userId,
              email: input.email,
              status: "pending_activation",
              invitationTokenHash: input.hash,
              invitationTokenExpiresAt: input.expiresAt,
            },
            data: {
              invitationTokenHash: null,
              invitationTokenExpiresAt: null,
            },
          });
        },
      })
    );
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
    const now = input.now ?? (yield* DateTime.nowAsDate);

    const claim = yield* inIdentityTransaction(
      reason,
      claimInvitation(input, now, queue)
    );

    if (claim === null) {
      return "idle" as const;
    }

    const outcome = yield* input.send(claim.message);

    yield* inIdentityTransaction(
      reason,
      Effect.gen(function* finishDispatch() {
        if (outcome === "quota" && claim.provisionalToken !== null) {
          yield* clearRefusedInvitation(queue, {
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
