import { listPermissionMatrix } from "@catalyst-v2/core/identity";
import type { PermissionGrantRow } from "@catalyst-v2/core/identity";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { requirePermission } from "#lib/server/permission.ts";

type AdminActor = Awaited<ReturnType<typeof requireAdmin>>["actor"];

export const requireMatrixReader = async (request: Request) => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "permission",
    targetId: null,
    targetType: "permission",
  });
  return actor;
};

export const loadMatrix = async (
  actor: AdminActor
): Promise<PermissionGrantRow[]> => {
  const result = await runServerEffect(listPermissionMatrix({ actor }));
  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
  return result.value;
};
