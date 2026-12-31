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
const contactNumberMaxLength = 30;

export const readAdminContactNumber = Effect.fn(
  "identity.readAdminContactNumber"
)(function* readAdminContactNumber(input: { actor: Actor }) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "account",
    targetId: input.actor.userId,
    targetType: "account",
  });

  if (input.actor.role !== "admin") {
    return yield* identityForbiddenError("action_not_allowed");
  }

  const repository = yield* IdentityRepository;
  const current = yield* repository.getAccountProfile(input.actor.userId);

  if (!current) {
    return yield* identityNotFoundError("user_not_found");
  }

  return { phoneNumber: current.phoneNumber ?? "" };
});

export const updateAdminContactNumber = Effect.fn(
  "identity.updateAdminContactNumber"
)(function* updateAdminContactNumber(input: {
  actor: Actor;
  phoneNumber: string;
}) {
  const phoneNumber = input.phoneNumber.trim();

  if (phoneNumber.length > contactNumberMaxLength) {
    return yield* identityValidationError(
      "keep_contact_number_to_30_characters"
    );
  }

  yield* authorize({
    action: "update",
    actor: input.actor,
    resource: "account",
    targetId: input.actor.userId,
    targetType: "account",
  });

  if (input.actor.role !== "admin") {
    return yield* identityForbiddenError("action_not_allowed");
  }

  const repository = yield* IdentityRepository;

  return yield* Semaphore.withPermit(profileWriteSemaphore)(
    inIdentityTransaction(
      "could_not_change_the_account",
      Effect.gen(function* updateContactNumberTransaction() {
        const current = yield* repository.getAccountProfile(input.actor.userId);

        if (!current) {
          return yield* identityNotFoundError("user_not_found");
        }

        if ((current.phoneNumber ?? "") === phoneNumber) {
          return {
            changed: false,
            phoneNumber,
            previous: current.phoneNumber ?? "",
          };
        }

        const outcome = yield* repository.updateAdminContactNumber({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          phoneNumber,
          userId: input.actor.userId,
        });

        yield* recordIdentityAudits(
          outcome.auditEvents,
          "could_not_change_the_account"
        );

        return {
          changed: true,
          phoneNumber,
          previous: current.phoneNumber ?? "",
        };
      })
    )
  );
});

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
