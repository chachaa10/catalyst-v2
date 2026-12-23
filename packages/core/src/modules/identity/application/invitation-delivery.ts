import { createHash, createHmac } from "node:crypto";

import { invitationTtlHours } from "@core/modules/identity/domain/staff";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { DateTime, Effect } from "effect";

import { identityDatabaseError } from "./identity-errors";
import { inIdentityTransaction } from "./transaction";

type Outcome = "accepted" | "transient" | "quota" | "uncertain" | "failed";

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

const databaseFailure = (cause: unknown) =>
  identityDatabaseError(reason, cause);

const scope = {
  jobType: "email_notification" as const,
  subjectType: "activation",
};

const asDate = (ms: number) => DateTime.toDate(DateTime.makeUnsafe(ms));

const claimJob = async (
  db: DatabaseClient,
  input: DispatchInput,
  now: Date,
  day: Date
) => {
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('catalyst-invitation-dispatch'))`;

  const used = await db.job.count({
    where: {
      ...scope,
      OR: [
        { status: "completed", completedAt: { gte: day } },
        { status: "processing" },
        { lastError: "uncertain", updatedAt: { gte: day } },
      ],
    },
  });

  if (used >= (input.dailyLimit ?? 400)) {
    return null;
  }

  if (
    await db.job.findFirst({
      where: {
        ...scope,
        lastError: "quota",
        nextAttemptAt: { gt: now },
      },
    })
  ) {
    return null;
  }

  const target =
    input.email === undefined
      ? null
      : await db.user.findUnique({
          where: { email: input.email },
          select: { id: true },
        });

  if (input.email !== undefined && !target) {
    return null;
  }

  const job = await db.job.findFirst({
    where: {
      ...scope,
      subjectId: target?.id ?? { gt: 0n },
      status: { in: ["pending", "retry"] },
      OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }],
    },
    orderBy: { id: "asc" },
  });

  if (!job) {
    return null;
  }

  const user = await db.user.findFirst({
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
  });

  if (!user) {
    await db.job.update({
      where: { id: job.id },
      data: { status: "failed", lastError: "ineligible" },
    });

    return null;
  }

  const idempotencyKey = `activation-${String(job.id)}`;

  const token = createHmac("sha256", input.secret)
    .update(`${idempotencyKey}:${user.email}`)
    .digest("base64url");

  const invitationTokenHash = createHash("sha256").update(token).digest("hex");

  const expiresAt =
    user.invitationTokenExpiresAt ??
    asDate(now.getTime() + invitationTtlHours * 3_600_000);

  if (
    expiresAt <= now ||
    (user.invitationTokenHash !== null &&
      user.invitationTokenHash !== invitationTokenHash)
  ) {
    await db.job.update({
      where: { id: job.id },
      data: { status: "failed", lastError: "reissue" },
    });

    return null;
  }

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
  await db.job.update({
    where: { id: job.id },
    data: {
      status: "processing",
      attempts: { increment: 1 },
      lastError: null,
    },
  });

  return {
    job,
    message: { email: user.email, token, expiresAt, idempotencyKey },
  };
};

export const dispatchInvitation = Effect.fn("identity.dispatchInvitation")(
  function* dispatchInvitation(input: DispatchInput) {
    if (!input.secret) {
      return "failed" as const;
    }

    const now = input.now ?? (yield* DateTime.nowAsDate);
    const offset = 8 * 3_600_000;

    const day = asDate(
      Math.floor((now.getTime() + offset) / 86_400_000) * 86_400_000 - offset
    );

    const claim = yield* inIdentityTransaction(
      reason,
      withActiveDatabase((db) =>
        Effect.tryPromise({
          catch: databaseFailure,
          try: async () => await claimJob(db, input, now, day),
        })
      )
    );

    if (!claim) {
      return "idle" as const;
    }

    const outcome = yield* input.send(claim.message);

    const retry =
      outcome === "quota" ||
      (outcome === "transient" && claim.job.attempts < 4);

    const failureStatus = retry ? ("retry" as const) : ("failed" as const);

    const delay =
      outcome === "quota" ? 3_600_000 : 60_000 * 2 ** claim.job.attempts;

    yield* inIdentityTransaction(
      reason,
      withActiveDatabase((db) =>
        Effect.tryPromise({
          catch: databaseFailure,
          try: async () =>
            await db.job.update({
              where: { id: claim.job.id, status: "processing" },
              data: {
                status: outcome === "accepted" ? "completed" : failureStatus,
                completedAt: outcome === "accepted" ? now : null,
                nextAttemptAt: retry ? asDate(now.getTime() + delay) : null,
                lastError: outcome === "accepted" ? null : outcome,
              },
            }),
        })
      )
    );

    return outcome;
  }
);
