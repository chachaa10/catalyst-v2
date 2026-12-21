import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
import { findMatchingCompany } from "./find-matching-company";
import { recordOrganizationAudits } from "./organization-events";
import {
  organizationsConflictError,
  organizationsValidationError,
} from "./organizations-errors";
import type { CompanyProfileInput } from "./ports/organizations-repository";
import { OrganizationsRepository } from "./ports/organizations-repository";
import { inOrganizationsTransaction } from "./transaction";

export const signupEmployer = Effect.fn("organizations.signupEmployer")(
  function* signupEmployer(input: {
    actor: Actor;
    company: CompanyProfileInput;
  }) {
    yield* authorizeOrganizations({
      action: "create",
      actor: input.actor,
      resource: "company",
      targetType: "company",
    });
    const name = input.company.name.trim();
    const address = input.company.address.trim();

    if (name.length === 0 || address.length === 0) {
      return yield* organizationsValidationError(
        "company_name_address_required"
      );
    }

    const repository = yield* OrganizationsRepository;

    return yield* inOrganizationsTransaction(
      "create_company",
      Effect.gen(function* signupEmployerTransaction() {
        const held = yield* findMatchingCompany({
          actor: input.actor,
          address,
          name,
        });

        if (held) {
          return yield* organizationsConflictError(
            "company_already_held",
            held.name
          );
        }

        const outcome = yield* repository.signupEmployer({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          company: { ...input.company, address, name },
        });

        yield* recordOrganizationAudits(outcome.auditEvents, "create_company");

        return {
          companyId: outcome.companyId,
          membershipId: outcome.membershipId,
        };
      })
    );
  }
);
