import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, validationError } from "../../../shared/errors";
import { permissionCatalog } from "../academics.contract";
import { AcademicsRepository } from "./ports/academics-repository";

const requireAdmin = (actor: Actor) =>
  actor.role === "admin"
    ? null
    : forbiddenError("Only an admin can manage permissions.");

const validRoles = new Set([
  "STUDENT",
  "EMPLOYER",
  "AUDITOR",
  "ADVISER",
  "ADMIN",
]);

export const listPermissions = Effect.fn("academics.listPermissions")(
  function* listPermissions(input: { actor: Actor }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.listPermissions();
  }
);

export const savePermissions = Effect.fn("academics.savePermissions")(
  function* savePermissions(input: {
    actor: Actor;
    grants: {
      action: string;
      allowed: boolean;
      resource: string;
      role: string;
    }[];
  }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    for (const grant of input.grants) {
      if (!validRoles.has(grant.role)) {
        return yield* validationError(`Unknown role ${grant.role}.`);
      }
      if (
        !(permissionCatalog.resources as readonly string[]).includes(
          grant.resource
        )
      ) {
        return yield* validationError(`Unknown resource ${grant.resource}.`);
      }
      if (
        !(permissionCatalog.actions as readonly string[]).includes(grant.action)
      ) {
        return yield* validationError(`Unknown action ${grant.action}.`);
      }
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.savePermissions({
      actorId: input.actor.userId,
      grants: input.grants,
    });
  }
);
