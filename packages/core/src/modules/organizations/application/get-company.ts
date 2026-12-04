import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { notFoundError } from "@core/shared/errors";
import type { AppError } from "@core/shared/errors";
import { Effect } from "effect";

import { OrganizationsRepository } from "./ports/organizations-repository";

export const getCompany = Effect.fn("organizations.getCompany")(
  function* getCompany(input: { actor: Actor; companyId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "company",
      targetId: input.companyId,
      targetType: "company",
    });
    const repository = yield* OrganizationsRepository;

    const row = yield* repository.getCompany(input.companyId, {
      role: input.actor.role,
      userId: input.actor.userId,
    });

    if (row === null) {
      const failure: AppError = notFoundError("Company not found.");

      return yield* failure;
    }

    return row;
  }
);
