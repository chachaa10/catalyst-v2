import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
import { recordOrganizationAudits } from "./organization-events";
import { OrganizationsRepository } from "./ports/organizations-repository";
import { inOrganizationsTransaction } from "./transaction";

export const completeEvidenceRestoration = Effect.fn(
  "organizations.completeEvidenceRestoration"
)(function* completeEvidenceRestoration(input: {
  actor: Actor;
  companyId: string;
}) {
  yield* authorizeOrganizations({
    action: "restore",
    actor: input.actor,
    resource: "company",
    targetId: input.companyId,
    targetType: "company",
  });

  const repository = yield* OrganizationsRepository;

  return yield* inOrganizationsTransaction(
    "complete_evidence_restoration",
    Effect.gen(function* completeEvidenceRestorationTransaction() {
      const outcome = yield* repository.completeEvidenceRestoration({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        companyId: input.companyId,
      });

      yield* recordOrganizationAudits(
        outcome.auditEvents,
        "complete_evidence_restoration"
      );

      return outcome.completed;
    })
  );
});
