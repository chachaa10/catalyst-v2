import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { conflictError, validationError } from "@core/shared/errors";
import { Effect } from "effect";

import { findMatchingCompany } from "./find-matching-company";
import type { CompanyProfileInput } from "./ports/organizations-repository";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const signupEmployer = Effect.fn("organizations.signupEmployer")(
  function* signupEmployer(input: {
    actor: Actor;
    company: CompanyProfileInput;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "company",
      targetType: "company",
    });
    const name = input.company.name.trim();
    const address = input.company.address.trim();

    if (name.length === 0 || address.length === 0) {
      return yield* validationError("Enter the company name and address.");
    }

    const held = yield* findMatchingCompany({
      actor: input.actor,
      address,
      name,
    });

    if (held) {
      return yield* conflictError(
        `The school already holds ${held.name} at that address. Ask to join it instead of adding a second record.`
      );
    }

    const repository = yield* OrganizationsRepository;

    return yield* repository.signupEmployer({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      company: { ...input.company, address, name },
    });
  }
);
