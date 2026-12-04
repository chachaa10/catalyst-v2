import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import type { CompanyProfileInput } from "./ports/organizations-repository";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const resubmitCompany = Effect.fn("organizations.resubmitCompany")(
  function* resubmitCompany(input: {
    actor: Actor;
    company: CompanyProfileInput;
    companyId: string;
  }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "company",
      scope: { id: input.companyId, type: "company" },
      targetId: input.companyId,
      targetType: "company",
    });
    const repository = yield* OrganizationsRepository;

    return yield* repository.resubmitCompany({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      company: {
        ...input.company,
        address: input.company.address.trim(),
        name: input.company.name.trim(),
      },
      companyId: input.companyId,
    });
  }
);
