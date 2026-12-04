import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import type { AppError } from "@core/shared/errors";
import { notFoundError } from "@core/shared/errors";
import { Effect } from "effect";

import { OrganizationsRepository } from "./ports/organizations-repository";

export const getMoa = Effect.fn("organizations.getMoa")(
  function* getMoa(input: { actor: Actor; moaId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "moa",
      targetId: input.moaId,
      targetType: "moa",
    });
    const repository = yield* OrganizationsRepository;
    const row = yield* repository.getMoa(input.moaId);

    if (row === null) {
      return yield* notFoundError("MOA not found.") satisfies AppError;
    }

    return row;
  }
);
