import type { Actor } from "@core/shared/actor";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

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

    return yield* inIdentityTransaction(
      reason,
      Effect.gen(function* reissue() {
        const targetId = yield* withActiveDatabase((db) =>
          Effect.tryPromise({
            catch: (cause) => identityDatabaseError(reason, cause),
            try: async () => {
              await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('catalyst-invitation-dispatch'))`;

              const user = await db.user.findFirst({
                where: {
                  email,
                  status: "pending_activation",
                  archivedAt: null,
                  banned: false,
                  role: { in: ["student", "adviser", "auditor"] },
                  accounts: { none: {} },
                },
                select: { id: true },
              });

              if (!user) {
                return null;
              }

              const job = await db.job.findFirst({
                where: {
                  jobType: "email_notification",
                  subjectType: "activation",
                  subjectId: user.id,
                },
                orderBy: { id: "desc" },
              });

              if (
                !job ||
                job.status === "processing" ||
                job.lastError === "uncertain"
              ) {
                return null;
              }

              await db.user.update({
                where: { id: user.id, status: "pending_activation", email },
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
                  subjectId: user.id,
                  idempotencyKey: `activation:${String(user.id)}`,
                },
              });

              return String(user.id);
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
