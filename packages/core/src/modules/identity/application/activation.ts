import { createHash } from "node:crypto";

import { isPasswordValid } from "@catalyst-v2/auth/password-policy";
import { hashPassword } from "@core/shared/password-hash";
import { withActiveDatabase } from "@core/shared/transaction";
import { DateTime, Effect } from "effect";

import { identityDatabaseError } from "./identity-errors";
import { recordIdentityAudits } from "./identity-event-recording";
import { inIdentityTransaction } from "./transaction";

export const activateInvitation = Effect.fn("identity.activateInvitation")(
  function* activateInvitation(input: { token: string; password: string }) {
    if (
      !/^[A-Za-z0-9_-]{43}$/u.test(input.token) ||
      !isPasswordValid(input.password)
    ) {
      return false;
    }

    const invitationTokenHash = createHash("sha256")
      .update(input.token)
      .digest("hex");

    const reason = "could_not_change_the_account";

    return yield* inIdentityTransaction(
      reason,
      Effect.gen(function* activate() {
        const now = yield* DateTime.nowAsDate;

        const user = yield* withActiveDatabase((db) =>
          Effect.tryPromise({
            catch: (cause) => identityDatabaseError(reason, cause),
            try: async () => {
              const where = {
                archivedAt: null,
                banned: false,
                invitationTokenHash,
                invitationTokenExpiresAt: { gt: now },
                status: "pending_activation" as const,
                role: {
                  in: [
                    "student" as const,
                    "adviser" as const,
                    "auditor" as const,
                  ],
                },
              };

              const match = await db.user.findFirst({
                where,
                select: { id: true, role: true },
              });

              if (!match) {
                return null;
              }

              const updated = await db.user.updateMany({
                where: { ...where, id: match.id },
                data: {
                  invitationTokenHash: null,
                  invitationTokenExpiresAt: null,
                  emailVerified: true,
                  status: "active",
                  mustChangePassword: false,
                },
              });

              if (!updated.count) {
                return null;
              }

              await db.account.create({
                data: {
                  accountId: String(match.id),
                  providerId: "credential",
                  userId: match.id,
                  password: await hashPassword(input.password),
                },
              });

              return match;
            },
          })
        );

        if (!user) {
          return false;
        }

        yield* recordIdentityAudits(
          [
            {
              action: "identity.account.activate",
              actorId: String(user.id),
              actorRole: user.role,
              targetType: "user",
              targetId: String(user.id),
              outcome: "done",
            },
          ],
          reason
        );

        return true;
      })
    );
  }
);
