import { sameCompanyIdentity } from "@core/modules/organizations/application/find-matching-company";
import type { CompanyProfileInput } from "@core/modules/organizations/application/ports/organizations-repository";
import { OrganizationsRepository } from "@core/modules/organizations/application/ports/organizations-repository";
import { Effect } from "effect";

import { recordOrganizationAudits } from "./organization-events";
import {
  organizationsConflictError,
  organizationsValidationError,
} from "./organizations-errors";
import { inOrganizationsTransaction } from "./transaction";

export const registerEmployer = Effect.fn("organizations.registerEmployer")(
  function* registerEmployer(input: {
    company: CompanyProfileInput;
    userId: string;
  }) {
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
      Effect.gen(function* registerEmployerTransaction() {
        const rows = yield* repository.findCompaniesByAddress({ address });

        const held = rows.find((row) =>
          sameCompanyIdentity(row, { address, name })
        );

        if (held) {
          return yield* organizationsConflictError(
            "company_already_held",
            held.name
          );
        }

        const outcome = yield* repository.registerEmployer({
          actorId: input.userId,
          actorRole: "company_representative",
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
