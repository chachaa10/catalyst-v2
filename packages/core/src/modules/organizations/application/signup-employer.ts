import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { conflictError, validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import { findMatchingCompany } from "./find-matching-company";
import type { CompanyProfileInput } from "./ports/organizations-repository";
import { OrganizationsRepository } from "./ports/organizations-repository";

/**
 * An employer signup creates a pending company and a pending membership.
 * The employer writes for the company only after the admin approves it.
 *
 * BR-024: a name and address that the school already holds takes no second
 * record. The employer asks to join the existing company instead.
 */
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
