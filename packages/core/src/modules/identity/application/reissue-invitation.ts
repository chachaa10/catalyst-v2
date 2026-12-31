import { EmailQueue } from "@core/modules/notifications/email-queue.public";
import type { Actor } from "@core/shared/actor";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { and } from "@prisma/orm-postgres/orm-client";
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
  await db.orm.public.User.select("id", "invitationTokenExpiresAt")
    .where((u) =>
      and(
        u.email.eq(email),
        u.status.eq("pending_activation"),
        u.archivedAt.eq(null),
        u.banned.eq(false),
        u.role.in(["student", "adviser", "auditor"]),
        u.accounts.none()
      )
    )
    .first();

const findLatestActivationJob = async (db: DatabaseClient, userId: bigint) =>
  await db.orm.public.Job.where((j) =>
    and(
      j.jobType.eq("email_notification"),
      j.subjectType.eq("activation"),
      j.subjectId.eq(userId)
    )
  )
    .orderBy((j) => j.id.desc())
    .first();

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
  await db.orm.public.User.where((u) =>
    and(u.id.eq(userId), u.status.eq("pending_activation"), u.email.eq(email))
  ).updateFirst({
    email: corrected,
    invitationTokenHash: null,
    invitationTokenExpiresAt: null,
    emailVerified: false,
  });
  await db.orm.public.Job.where({ id: job.id }).updateFirst({
    idempotencyKey: null,
    ...(job.status === "completed"
      ? { status: "completed" as const }
      : { status: "failed" as const, lastError: "superseded" }),
  });
  await db.orm.public.Job.create({
    jobType: "email_notification",
    subjectType: "activation",
    subjectId: userId,
    idempotencyKey: `activation:${String(userId)}`,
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
