import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { roles } from "../../../shared/roles";
import type { PermissionGrantRow } from "../domain/permissions";
import {
  blocksAdminLockout,
  defaultGrantsFor,
  grantKey,
  isPermissionAction,
  isPermissionResource,
  permissionActions,
  permissionResources,
} from "../domain/permissions";
import { authorize } from "./authorize";
import { IdentityRepository } from "./ports/identity-repository";

/**
 * The full matrix: every role, resource, and action cell.
 * A cell with a stored row reads that row. A cell with no row reads the role
 * default, so a fresh database shows the shared matrix.
 */
export const listPermissionMatrix = Effect.fn("identity.listPermissionMatrix")(
  function* listPermissionMatrix(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "permission",
      targetId: null,
      targetType: "permission",
    });

    const repository = yield* IdentityRepository;
    const rows = yield* repository.listGrants();
    const saved = new Map(
      rows.map((row) => [
        `${row.role}:${row.resource}:${row.action}`,
        row.allowed,
      ])
    );

    return roles.flatMap((role) => {
      const defaults = new Set<string>(defaultGrantsFor(role));
      return permissionResources.flatMap((resource) =>
        permissionActions.map((action) => {
          const key = `${role}:${resource}:${action}`;
          return {
            action,
            allowed: saved.get(key) ?? defaults.has(grantKey(resource, action)),
            resource,
            role,
          } satisfies PermissionGrantRow;
        })
      );
    });
  }
);

export const savePermissionMatrix = Effect.fn("identity.savePermissionMatrix")(
  function* savePermissionMatrix(input: {
    actor: Actor;
    requestId?: string | null;
    rows: PermissionGrantRow[];
  }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      requestId: input.requestId ?? null,
      resource: "permission",
      targetId: null,
      targetType: "permission",
    });

    for (const row of input.rows) {
      if (!isPermissionResource(row.resource)) {
        return yield* validationError(`Unknown resource ${row.resource}.`);
      }
      if (!isPermissionAction(row.action)) {
        return yield* validationError(`Unknown action ${row.action}.`);
      }
    }

    if (blocksAdminLockout(input.rows)) {
      return yield* validationError("The save would lock out every admin.");
    }

    const repository = yield* IdentityRepository;
    return yield* repository.saveGrants({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      rows: input.rows,
    });
  }
);

/** Publish one selected group without relying on a route-level matrix snapshot. */
export const savePermissionGroup = Effect.fn("identity.savePermissionGroup")(
  function* savePermissionGroup(input: {
    actor: Actor;
    requestId?: string | null;
    rows: PermissionGrantRow[];
  }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      requestId: input.requestId ?? null,
      resource: "permission",
      targetId: null,
      targetType: "permission",
    });
    for (const row of input.rows) {
      if (!isPermissionResource(row.resource)) {
        return yield* validationError(`Unknown resource ${row.resource}.`);
      }
      if (!isPermissionAction(row.action)) {
        return yield* validationError(`Unknown action ${row.action}.`);
      }
    }
    const repository = yield* IdentityRepository;
    const result = yield* repository.publishGrants({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      rows: input.rows,
    });
    if (result.status === "lockout") {
      return yield* validationError("The save would lock out every admin.");
    }
    return { rows: result.rows, status: result.status };
  }
);
