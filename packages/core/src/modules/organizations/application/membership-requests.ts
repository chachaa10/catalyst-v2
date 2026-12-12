import { recordAuditEvent } from "@core/modules/audit/audit.public";
import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import type { AppError } from "@core/shared/errors";
import { forbiddenError, validationError } from "@core/shared/errors";
import { DateTime, Effect } from "effect";

import { OrganizationsRepository } from "./ports/organizations-repository";

const fail = (error: AppError) => Effect.fail(error);

const requireEmployer = Effect.fn("organizations.requireEmployer")(
  function* requireEmployer(actor: Actor) {
    if (actor.role !== "employer") {
      return yield* fail(
        forbiddenError("The membership belongs to the employer account.")
      );
    }

    return actor;
  }
);

export const requestMembership = Effect.fn("organizations.requestMembership")(
  function* requestMembership(input: {
    actor: Actor;
    actorName?: string | null;
    companyId: string;
    proofFileId?: string | null;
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
      return yield* fail(validationError("Choose the company to join."));
    }

    const proofFileId = input.proofFileId?.trim() ?? "";

    if (proofFileId.length === 0) {
      return yield* fail(
        validationError("Attach proof of authority for this company.")
      );
    }

    const repository = yield* OrganizationsRepository;

    const verified = yield* repository.actorIsActiveEmployer({
      userId: input.actor.userId,
    });

    if (!verified) {
      return yield* fail(
        forbiddenError("An active employer account asks to join a company.")
      );
    }

    return yield* repository.requestMembership({
      actorId: input.actor.userId,
      actorName: input.actorName?.trim() ?? "",
      actorRole: input.actor.role,
      companyId: input.companyId.trim(),
      now: yield* DateTime.nowAsDate,
      proofFileId,
    });
  }
);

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

  if (
    input.actor.scopeType !== "company" ||
    input.actor.scopeId === null ||
    input.actor.scopeId === ""
  ) {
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

    return yield* fail(
      forbiddenError("The company placements belong to a company account.")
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

    return yield* fail(
      forbiddenError(
        "An active membership is needed to read the company placements."
      )
    );
  }

  return yield* repository.listCompanyPlacements({
    companyId: input.actor.scopeId,
    search: input.search?.trim() ?? "",
  });
});
