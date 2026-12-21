import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
import { recordOrganizationAudits } from "./organization-events";
import type { CompanyProfileInput } from "./ports/organizations-repository";
import { OrganizationsRepository } from "./ports/organizations-repository";
import { inOrganizationsTransaction } from "./transaction";

export const resubmitCompany = Effect.fn("organizations.resubmitCompany")(
  function* resubmitCompany(input: {
    actor: Actor;
    company: CompanyProfileInput;
    companyId: string;
  }) {
    yield* authorizeOrganizations({
      action: "update",
      actor: input.actor,
      resource: "company",
      scope: { id: input.companyId, type: "company" },
      targetId: input.companyId,
      targetType: "company",
    });
    const repository = yield* OrganizationsRepository;

    return yield* inOrganizationsTransaction(
      "resubmit_company",
      Effect.gen(function* resubmitCompanyTransaction() {
        const outcome = yield* repository.resubmitCompany({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          company: {
            ...input.company,
            address: input.company.address.trim(),
            name: input.company.name.trim(),
          },
          companyId: input.companyId,
        });

        yield* recordOrganizationAudits(
          outcome.auditEvents,
          "resubmit_company"
        );

        return outcome.company;
      })
    );
  }
);
