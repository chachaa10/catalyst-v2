import type { Actor } from "@core/shared/actor";
import { Effect, Semaphore } from "effect";

import { authorize } from "./authorize";
import {
  identityForbiddenError,
  identityNotFoundError,
  identityValidationError,
} from "./identity-errors";
import { recordIdentityAudits } from "./identity-event-recording";
import { IdentityRepository } from "./ports/identity-repository";
import { inIdentityTransaction } from "./transaction";

export interface UpdateDisplayNameInput {
  actor: Actor;
  name: string;
  requestId?: string | null;
}

const profileWriteSemaphore = Semaphore.makeUnsafe(1);

export const updateDisplayName = Effect.fn("identity.updateDisplayName")(
  function* updateDisplayName(input: UpdateDisplayNameInput) {
    const name = input.name.trim();

    if (name.length < 2) {
      return yield* identityValidationError("enter_the_name");
    }

    yield* authorize({
      action: "update",
      actor: input.actor,
      requestId: input.requestId ?? null,
      resource: "account",
      targetId: input.actor.userId,
      targetType: "account",
    });

    if (input.actor.role === "admin") {
      return yield* identityForbiddenError("action_not_allowed");
    }

    const repository = yield* IdentityRepository;

    return yield* Semaphore.withPermit(profileWriteSemaphore)(
      inIdentityTransaction(
        "could_not_change_the_account",
        Effect.gen(function* updateDisplayNameTransaction() {
          const current = yield* repository.getAccountProfile(
            input.actor.userId
          );

          if (!current) {
            return yield* identityNotFoundError("user_not_found");
          }

          if (current.name === name) {
            return {
              before: current.name,
              changed: false,
              email: current.email,
              name,
            };
          }

          const outcome = yield* repository.updateDisplayName({
            actorId: input.actor.userId,
            actorRole: input.actor.role,
            name,
            userId: input.actor.userId,
          });

          yield* recordIdentityAudits(
            outcome.auditEvents,
            "could_not_change_the_account"
          );

          return {
            before: current.name,
            changed: true,
            email: current.email,
            name,
          };
        })
      )
    );
  }
);
