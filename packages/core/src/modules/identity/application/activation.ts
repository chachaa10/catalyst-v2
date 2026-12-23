import { createHash } from "node:crypto";

import { isPasswordValid } from "@catalyst-v2/auth/password-policy";
import { hashPassword } from "@core/shared/password-hash";
import { DateTime, Effect } from "effect";

import { identityDatabaseError } from "./identity-errors";
import { recordIdentityAudits } from "./identity-event-recording";
import { IdentityRepository } from "./ports/identity-repository";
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
        const repository = yield* IdentityRepository;

        const match = yield* repository.findInvitationActivation({
          invitationTokenHash,
          now,
        });

        if (!match) {
          return false;
        }

        const passwordHash = yield* Effect.tryPromise({
          catch: (cause) => identityDatabaseError(reason, cause),
          try: async () => await hashPassword(input.password),
        });

        const consumed = yield* repository.consumeInvitationActivation({
          id: match.id,
          invitationTokenHash,
          now,
          passwordHash,
        });

        if (!consumed) {
          return false;
        }

        yield* recordIdentityAudits(
          [
            {
              action: "identity.account.activate",
              actorId: String(match.id),
              actorRole: match.role,
              targetType: "user",
              targetId: String(match.id),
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
