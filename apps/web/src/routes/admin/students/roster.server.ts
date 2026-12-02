import { listStudents } from "@catalyst-v2/core/students";
import type { StudentRow } from "@catalyst-v2/core/students";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { requirePermission } from "#lib/server/permission.ts";

export const loadRoster = async (request: Request): Promise<StudentRow[]> => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "student",
    targetType: "student",
  });
  const result = await runServerEffect(listStudents({ actor }));
  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
  return result.value;
};
