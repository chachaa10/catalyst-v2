import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { roles } from "../../../shared/roles";
import type { PermissionGrantRow } from "../domain/permissions";
import {
  blocksAdminLockout,
  isPermissionAction,
  isPermissionResource,
  permissionActions,
  permissionResources,
} from "../domain/permissions";
import { authorize } from "./authorize";
import { IdentityRepository } from "./ports/identity-repository";

/**
 * The full matrix: every role, resource, and action cell.
 * A cell that holds no row reads as not allowed.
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
    const adminGrants = rows
      .filter((row) => row.role === "admin" && row.allowed)
      .map((row) => `${row.resource}:${row.action}`);
    const seeded = adminGrants.length === 0;
    const defaults = seeded ? yield* repository.grantsForRole("admin") : [];

    return roles.flatMap((role) =>
      permissionResources.flatMap((resource) =>
        permissionActions.map((action) => {
          const key = `${role}:${resource}:${action}`;
          const fallback = defaults.some(
            (row) =>
              row.allowed && row.resource === resource && row.action === action
          );
          const stored = saved.get(key);
          return {
            action,
            allowed: stored ?? fallback,
            resource,
            role,
          } satisfies PermissionGrantRow;
        })
      )
    );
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
