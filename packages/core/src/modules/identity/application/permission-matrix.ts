import type { PermissionGrantRow } from "@core/modules/identity/domain/permissions";
import {
  blocksAdminLockout,
  defaultGrantsFor,
  grantKey,
  isPermissionAction,
  isPermissionResource,
  permissionActions,
  permissionResources,
} from "@core/modules/identity/domain/permissions";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import type { AppError } from "@core/shared/errors";
import { roles } from "@core/shared/roles";
import { Effect } from "effect";

import { authorize } from "./authorize";
import { IdentityRepository } from "./ports/identity-repository";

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
    const rows = yield* repository.listGrants;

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
      const resource: string = row.resource;
      const action: string = row.action;

      if (!isPermissionResource(resource)) {
        const failure: AppError = validationError(
          `Unknown resource ${resource}.`
        );

        return yield* failure;
      }

      if (!isPermissionAction(action)) {
        const failure: AppError = validationError(`Unknown action ${action}.`);

        return yield* failure;
      }
    }

    if (blocksAdminLockout(input.rows)) {
      const failure: AppError = validationError(
        "The save would lock out every admin."
      );

      return yield* failure;
    }

    const repository = yield* IdentityRepository;

    return yield* repository.saveGrants({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      rows: input.rows,
    });
  }
);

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
      const resource: string = row.resource;
      const action: string = row.action;

      if (!isPermissionResource(resource)) {
        const failure: AppError = validationError(
          `Unknown resource ${resource}.`
        );

        return yield* failure;
      }

      if (!isPermissionAction(action)) {
        const failure: AppError = validationError(`Unknown action ${action}.`);

        return yield* failure;
      }
    }

    const repository = yield* IdentityRepository;

    const result = yield* repository.publishGrants({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      rows: input.rows,
    });

    if (result.status === "lockout") {
      const failure: AppError = validationError(
        "The save would lock out every admin."
      );

      return yield* failure;
    }

    return { rows: result.rows, status: result.status };
  }
);
