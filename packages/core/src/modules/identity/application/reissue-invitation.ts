import { EmailQueue } from "@core/modules/notifications/email-queue.public";
import type { Actor } from "@core/shared/actor";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { DateTime, Effect } from "effect";

import { authorize } from "./authorize";
import {
  identityDatabaseError,
  identityForbiddenError,
  identityValidationError,
} from "./identity-errors";
import { recordIdentityAudits } from "./identity-event-recording";
import { inIdentityTransaction } from "./transaction";

interface ReissueInput {
  actor: Actor;
  email: string;
  correctedEmail?: string;
}

const reason = "could_not_create_the_invitation";

interface ActivationJob {
  id: bigint;
  status: string;
  lastError: string | null;
}

const findPendingInvitationUser = async (db: DatabaseClient, email: string) =>
  await db.user.findFirst({
    where: {
      email,
      status: "pending_activation",
      archivedAt: null,
      banned: false,
      role: { in: ["student", "adviser", "auditor"] },
      accounts: { none: {} },
    },
    select: { id: true, invitationTokenExpiresAt: true },
  });

const findLatestActivationJob = async (db: DatabaseClient, userId: bigint) =>
  await db.job.findFirst({
    where: {
      jobType: "email_notification",
      subjectType: "activation",
      subjectId: userId,
    },
    orderBy: { id: "desc" },
  });

const canSupersedeActivationJob = (
  job: ActivationJob | null
): job is ActivationJob =>
  job !== null && job.status !== "processing" && job.lastError !== "uncertain";

const canReuseActivationJob = (
  job: ActivationJob,
  email: string,
  corrected: string,
  expiresAt: Date | null,
  now: Date
) =>
  email === corrected &&
  (job.status === "pending" || job.status === "retry") &&
  (expiresAt === null || expiresAt > now);

const supersedeActivationJob = async (
  db: DatabaseClient,
  userId: bigint,
  job: ActivationJob,
  email: string,
  corrected: string
) => {
  await db.user.update({
    where: { id: userId, status: "pending_activation", email },
    data: {
      email: corrected,
      invitationTokenHash: null,
      invitationTokenExpiresAt: null,
      emailVerified: false,
    },
  });
  await db.job.update({
    where: { id: job.id },
    data: {
      idempotencyKey: null,
      ...(job.status === "completed"
        ? { status: "completed" as const }
        : { status: "failed" as const, lastError: "superseded" }),
    },
  });
  await db.job.create({
    data: {
      jobType: "email_notification",
      subjectType: "activation",
      subjectId: userId,
      idempotencyKey: `activation:${String(userId)}`,
    },
  });

  return String(userId);
};

export const reissueInvitation = Effect.fn("identity.reissueInvitation")(
  function* reissueInvitation(input: ReissueInput) {
    yield* authorize({
      actor: input.actor,
      action: "create",
      resource: "invitation",
      targetType: "invitation",
    });

    if (input.actor.role !== "admin") {
      return yield* identityForbiddenError("action_not_allowed");
    }

    const email = input.email.trim().toLowerCase();
    const corrected = (input.correctedEmail ?? email).trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(corrected)) {
      return yield* identityValidationError("enter_a_valid_email");
    }

    const now = yield* DateTime.nowAsDate;

    return yield* inIdentityTransaction(
      reason,
      Effect.gen(function* reissue() {
        const queue = yield* EmailQueue;

        yield* queue.acquireLock.pipe(
          Effect.mapError((cause) => identityDatabaseError(reason, cause))
        );

        const targetId = yield* withActiveDatabase((db) =>
          Effect.tryPromise({
            catch: (cause) => identityDatabaseError(reason, cause),
            try: async () => {
              const user = await findPendingInvitationUser(db, email);

              if (!user) {
                return null;
              }

              const job = await findLatestActivationJob(db, user.id);

              if (!canSupersedeActivationJob(job)) {
                return null;
              }

              if (
                canReuseActivationJob(
                  job,
                  email,
                  corrected,
                  user.invitationTokenExpiresAt,
                  now
                )
              ) {
                return String(user.id);
              }

              return await supersedeActivationJob(
                db,
                user.id,
                job,
                email,
                corrected
              );
            },
          })
        );

        if (targetId === null) {
          return false;
        }

        yield* recordIdentityAudits(
          [
            {
              action: "identity.invitation.reissue",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              targetType: "user",
              targetId,
              outcome: "done",
              metadata: { addressChanged: email !== corrected },
            },
          ],
          reason
        );

        return true;
      })
    );
  }
);
