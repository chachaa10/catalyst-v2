import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import type { PermissionAction } from "../../identity/domain/permissions";
import { authorize } from "../../identity/identity.public";
import type { CompanyDecision } from "../domain/company-policy";
import { needsReason } from "../domain/company-policy";
import { OrganizationsRepository } from "./ports/organizations-repository";

const actionFor = (decision: CompanyDecision): PermissionAction => {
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
    yield* authorize({
      action: actionFor(input.decision),
      actor: input.actor,
      resource: "company",
      scope: { id: input.companyId, type: "company" },
      targetId: input.companyId,
      targetType: "company",
    });
    const reason = input.reason.trim();
    if (needsReason(input.decision) && reason.length === 0) {
      return yield* validationError("The reason is needed.");
    }
    const repository = yield* OrganizationsRepository;
    return yield* repository.decideCompany({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      companyId: input.companyId,
      decision: input.decision,
      reason,
    });
  }
);
