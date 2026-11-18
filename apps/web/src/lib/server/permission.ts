import type {
  Actor,
  PermissionAction,
  PermissionResource,
  RecordScope,
} from "@catalyst-v2/core/identity";
import { authorize } from "@catalyst-v2/core/identity";
import { error } from "@sveltejs/kit";

import { appErrorMessage, appErrorStatus } from "./admin.server";
import { runServerEffect } from "./effect-result.server";

/**
 * Check the role, the permission, and the scope on the server.
 * A denial returns 403 and the guard has already written the denial row.
 */
export const requirePermission = async (input: {
  action: PermissionAction;
  actor: Actor;
  requestId?: string | null;
  resource: PermissionResource;
  scope?: RecordScope | null;
  targetId?: string | null;
  targetType: string;
}): Promise<void> => {
  const result = await runServerEffect(
    authorize({
      action: input.action,
      actor: input.actor,
      requestId: input.requestId ?? null,
      resource: input.resource,
      scope: input.scope ?? null,
      targetId: input.targetId ?? null,
      targetType: input.targetType,
    })
  );

  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
};

/** The grant set from the layout load. The screen hides a control with it. */
export const grantsOf = (actor: Actor): readonly string[] => actor.grants ?? [];
