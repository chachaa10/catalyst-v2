import type { CompanyDecision } from "@core/modules/organizations/domain/company-policy";
import { needsReason } from "@core/modules/organizations/domain/company-policy";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
import { recordOrganizationAudits } from "./organization-events";
import { organizationsValidationError } from "./organizations-errors";
import { OrganizationsRepository } from "./ports/organizations-repository";
import { inOrganizationsTransaction } from "./transaction";

const actionFor = (decision: CompanyDecision) => {
  if (decision === "suspend") {
    return "suspend";
  }

  if (decision === "reinstate") {
    return "reinstate";
  }

  return "decide";
};

export const decideCompany = Effect.fn("organizations.decideCompany")(
  function* decideCompany(input: {
    actor: Actor;
    companyId: string;
    decision: CompanyDecision;
    reason: string;
  }) {
    yield* authorizeOrganizations({
      action: actionFor(input.decision),
      actor: input.actor,
      resource: "company",
      scope: { id: input.companyId, type: "company" },
      targetId: input.companyId,
      targetType: "company",
    });
    const reason = input.reason.trim();

    if (needsReason(input.decision) && reason.length === 0) {
      return yield* organizationsValidationError("reason_required");
    }

    const repository = yield* OrganizationsRepository;

    return yield* inOrganizationsTransaction(
      "decide_company",
      Effect.gen(function* decideCompanyTransaction() {
        const outcome = yield* repository.decideCompany({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          companyId: input.companyId,
          decision: input.decision,
          reason,
        });

        yield* recordOrganizationAudits(outcome.auditEvents, "decide_company");

        return outcome.company;
      })
    );
  }
);
