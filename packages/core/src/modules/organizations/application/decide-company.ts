import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, validationError } from "../../../shared/errors";
import { needsReason } from "../domain/company-policy";
import type { CompanyDecision } from "../domain/company-policy";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const decideCompany = Effect.fn("organizations.decideCompany")(
  function* decideCompany(input: {
    actor: Actor;
    companyId: string;
    decision: CompanyDecision;
    reason: string;
  }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can decide a company.");
    }
    if (needsReason(input.decision) && input.reason.trim().length === 0) {
      return yield* validationError("A reason is needed for this decision.");
    }
    const repository = yield* OrganizationsRepository;
    return yield* repository.decideCompany({
      actorId: input.actor.userId,
      companyId: input.companyId,
      decision: input.decision,
      reason: input.reason.trim(),
    });
  }
);
