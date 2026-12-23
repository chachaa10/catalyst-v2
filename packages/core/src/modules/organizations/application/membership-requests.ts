import { recordAuditEvent } from "@core/modules/audit/audit.public";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
import {
  queueOrganizationNotices,
  recordOrganizationAudits,
} from "./organization-events";
import {
  organizationsDatabaseError,
  organizationsForbiddenError,
  organizationsValidationError,
} from "./organizations-errors";
import { OrganizationsRepository } from "./ports/organizations-repository";
import { inOrganizationsTransaction } from "./transaction";

const requireEmployer = Effect.fn("organizations.requireEmployer")(
  function* requireEmployer(actor: Actor) {
    if (actor.role !== "company_representative") {
      return yield* organizationsForbiddenError("employer_account_only");
    }

    return actor;
  }
);

const auditDenial = (input: { actor: Actor; reason: string }) =>
  recordAuditEvent({
    action: "placement.read",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: { scope: "company" },
    outcome: "denied",
    reason: input.reason,
    targetId: null,
    targetType: "placement",
  }).pipe(
    Effect.mapError((cause) =>
      organizationsDatabaseError("read_placements", cause)
    )
  );

export const requestMembership = Effect.fn("organizations.requestMembership")(
  function* requestMembership(input: {
    actor: Actor;
    actorName?: string | null;
    companyId: string;
    proofFileId?: string | null;
  }) {
    yield* authorizeOrganizations({
      action: "create",
      actor: input.actor,
      resource: "membership",
      targetId: input.companyId,
      targetType: "membership",
    });
    yield* requireEmployer(input.actor);

    if (input.companyId.trim().length === 0) {
      return yield* organizationsValidationError("company_required");
    }

    const proofFileId = input.proofFileId?.trim() ?? "";

    if (proofFileId.length === 0) {
      return yield* organizationsValidationError("proof_required");
    }

    const repository = yield* OrganizationsRepository;

    return yield* inOrganizationsTransaction(
      "request_membership",
      Effect.gen(function* requestMembershipTransaction() {
        const verified = yield* repository.actorIsActiveEmployer({
          userId: input.actor.userId,
        });

        if (!verified) {
          return yield* organizationsForbiddenError("active_employer_only");
        }

        const outcome = yield* repository.requestMembership({
          actorId: input.actor.userId,
          actorName: input.actorName?.trim() ?? "",
          actorRole: input.actor.role,
          companyId: input.companyId.trim(),
          now: yield* DateTime.nowAsDate,
          proofFileId,
        });

        yield* recordOrganizationAudits(
          outcome.auditEvents,
          "request_membership"
        );
        yield* queueOrganizationNotices(
          outcome.noticeEvents,
          "request_membership"
        );

        return outcome.membership;
      })
    );
  }
);

export const listOwnMemberships = Effect.fn("organizations.listOwnMemberships")(
  function* listOwnMemberships(input: { actor: Actor }) {
    yield* authorizeOrganizations({
      action: "read",
      actor: input.actor,
      resource: "membership",
      targetType: "membership",
    });
    yield* requireEmployer(input.actor);
    const repository = yield* OrganizationsRepository;

    return yield* repository.listOwnMemberships({
      userId: input.actor.userId,
    });
  }
);

export const listCompanyPlacements = Effect.fn(
  "organizations.listCompanyPlacements"
)(function* listCompanyPlacements(input: {
  actor: Actor;
  search?: string | null;
}) {
  yield* authorizeOrganizations({
    action: "read",
    actor: input.actor,
    resource: "placement",
    targetType: "placement",
  });

  if (
    input.actor.scopeType !== "company" ||
    input.actor.scopeId === null ||
    input.actor.scopeId === ""
  ) {
    yield* auditDenial({ actor: input.actor, reason: "out of scope" });

    return yield* organizationsForbiddenError("company_account_only");
  }

  const repository = yield* OrganizationsRepository;

  const active = yield* repository.membershipIsActive({
    companyId: input.actor.scopeId,
    userId: input.actor.userId,
  });

  if (!active) {
    yield* auditDenial({ actor: input.actor, reason: "out of scope" });

    return yield* organizationsForbiddenError("active_membership_required");
  }

  return yield* repository.listCompanyPlacements({
    companyId: input.actor.scopeId,
    search: input.search?.trim() ?? "",
  });
});
