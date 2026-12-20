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
import { roles } from "@core/shared/roles";
import { Effect } from "effect";

import { authorize } from "./authorize";
import { identityValidationError } from "./identity-errors";
import { recordIdentityAudits } from "./identity-event-recording";
import { IdentityRepository } from "./ports/identity-repository";
import { inIdentityTransaction } from "./transaction";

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
        return yield* identityValidationError("unknown_resource", {
          detail: resource,
        });
      }

      if (!isPermissionAction(action)) {
        return yield* identityValidationError("unknown_action", {
          detail: action,
        });
      }
    }

    if (blocksAdminLockout(input.rows)) {
      return yield* identityValidationError(
        "the_save_would_lock_out_every_admin"
      );
    }

    const repository = yield* IdentityRepository;

    return yield* inIdentityTransaction(
      "could_not_save_the_permissions",
      Effect.gen(function* saveGrantsTransaction() {
        const outcome = yield* repository.saveGrants({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          rows: input.rows,
        });

        yield* recordIdentityAudits(
          outcome.auditEvents,
          "could_not_save_the_permissions"
        );

        return outcome.rows;
      })
    );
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
        return yield* identityValidationError("unknown_resource", {
          detail: resource,
        });
      }

      if (!isPermissionAction(action)) {
        return yield* identityValidationError("unknown_action", {
          detail: action,
        });
      }
    }

    const repository = yield* IdentityRepository;

    const result = yield* inIdentityTransaction(
      "could_not_publish_the_permissions",
      Effect.gen(function* publishGrantsTransaction() {
        const outcome = yield* repository.publishGrants({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          rows: input.rows,
        });

        yield* recordIdentityAudits(
          outcome.auditEvents,
          "could_not_publish_the_permissions"
        );

        return { rows: outcome.rows, status: outcome.status };
      })
    );

    if (result.status === "lockout") {
      return yield* identityValidationError(
        "the_save_would_lock_out_every_admin"
      );
    }

    return { rows: result.rows, status: result.status };
  }
);
