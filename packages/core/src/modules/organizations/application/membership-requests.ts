import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, validationError } from "../../../shared/errors";
import { recordAuditEvent } from "../../audit/audit.public";
import { authorize } from "../../identity/identity.public";
import { OrganizationsRepository } from "./ports/organizations-repository";

const requireEmployer = Effect.fn("organizations.requireEmployer")(
  function* requireEmployer(actor: Actor) {
    if (actor.role !== "employer") {
      return yield* forbiddenError(
        "The membership belongs to the employer account."
      );
    }
  }
);

/**
 * The employer asks to act for an existing company.
 * The Admin decides. This command grants nothing on its own, so the posting
 * permission still waits for the decision.
 */
export const requestMembership = Effect.fn("organizations.requestMembership")(
  function* requestMembership(input: {
    actor: Actor;
    actorName?: string | null;
    companyId: string;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "membership",
      targetId: input.companyId,
      targetType: "membership",
    });
    yield* requireEmployer(input.actor);
    if (input.companyId.trim().length === 0) {
      return yield* validationError("Choose the company to join.");
    }
    const repository = yield* OrganizationsRepository;
    const verified = yield* repository.actorIsActiveEmployer({
      userId: input.actor.userId,
    });
    if (!verified) {
      return yield* forbiddenError(
        "An active employer account asks to join a company."
      );
    }
    return yield* repository.requestMembership({
      actorId: input.actor.userId,
      actorName: input.actorName?.trim() ?? "",
      actorRole: input.actor.role,
      companyId: input.companyId.trim(),
      now: new Date(),
    });
  }
);

/** The memberships of the signed-in employer, newest request first. */
export const listOwnMemberships = Effect.fn("organizations.listOwnMemberships")(
  function* listOwnMemberships(input: { actor: Actor }) {
    yield* authorize({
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

/**
 * The students hosted at the own company, with the narrow fields only.
 * A caller outside the company answers forbidden and writes a denial row, so an
 * empty list always means "this company hosts no student".
 */
export const listCompanyPlacements = Effect.fn(
  "organizations.listCompanyPlacements"
)(function* listCompanyPlacements(input: {
  actor: Actor;
  search?: string | null;
}) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "placement",
    targetType: "placement",
  });
  if (input.actor.scopeType !== "company" || !input.actor.scopeId) {
    yield* recordAuditEvent({
      action: "placement.read",
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      metadata: { scope: "company" },
      outcome: "denied",
      reason: "out of scope",
      targetId: null,
      targetType: "placement",
    });
    return yield* forbiddenError(
      "The company placements belong to a company account."
    );
  }
  const repository = yield* OrganizationsRepository;
  const active = yield* repository.membershipIsActive({
    companyId: input.actor.scopeId,
    userId: input.actor.userId,
  });
  if (!active) {
    yield* recordAuditEvent({
      action: "placement.read",
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      metadata: { scope: "company" },
      outcome: "denied",
      reason: "out of scope",
      targetId: null,
      targetType: "placement",
    });
    return yield* forbiddenError(
      "An active membership is needed to read the company placements."
    );
  }
  return yield* repository.listCompanyPlacements({
    companyId: input.actor.scopeId,
    search: input.search?.trim() ?? "",
  });
});
