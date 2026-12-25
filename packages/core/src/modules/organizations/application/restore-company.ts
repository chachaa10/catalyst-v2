import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
import { recordOrganizationAudits } from "./organization-events";
import { organizationsValidationError } from "./organizations-errors";
import { OrganizationsRepository } from "./ports/organizations-repository";
import { inOrganizationsTransaction } from "./transaction";

const institutionScopeOf = (actor: Actor) =>
  actor.scopeType === "institution" ? actor.scopeId : null;

export const restoreCompany = Effect.fn("organizations.restoreCompany")(
  function* restoreCompany(input: {
    actor: Actor;
    companyId: string;
    reason: string;
  }) {
    yield* authorizeOrganizations({
      action: "restore",
      actor: input.actor,
      resource: "company",
      targetId: input.companyId,
      targetType: "company",
    });

    const reason = input.reason?.trim() ?? "";

    if (reason.length === 0) {
      return yield* organizationsValidationError("reason_required");
    }

    if (reason.length > 2000) {
      return yield* organizationsValidationError("reason_too_long");
    }

    const repository = yield* OrganizationsRepository;
    const current = yield* DateTime.nowAsDate;

    return yield* inOrganizationsTransaction(
      "restore_company",
      Effect.gen(function* restoreCompanyTransaction() {
        const outcome = yield* repository.restoreCompany({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          companyId: input.companyId,
          institutionId: institutionScopeOf(input.actor),
          now: current,
          reason,
          today: current,
        });

        yield* recordOrganizationAudits(outcome.auditEvents, "restore_company");

        const refreshed = yield* repository.getCompanyLifecycle({
          companyId: input.companyId,
          institutionId: institutionScopeOf(input.actor),
          today: current,
        });

        return {
          approvalReused: outcome.approvalReused,
          company: refreshed ?? outcome.company,
          requestedEvidence: outcome.requestedEvidence,
        };
      })
    );
  }
);
