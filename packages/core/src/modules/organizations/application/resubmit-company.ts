import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { authorize } from "../../identity/identity.public";
import type { CompanyProfileInput } from "./ports/organizations-repository";
import { OrganizationsRepository } from "./ports/organizations-repository";

/** A rejected company returns to pending when the employer submits again. */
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
