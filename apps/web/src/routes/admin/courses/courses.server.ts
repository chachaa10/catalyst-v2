import { listCourses } from "@catalyst-v2/core/academics";
import type { CourseRow } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { requirePermission } from "#lib/server/permission.ts";

export const loadCourses = async (request: Request): Promise<CourseRow[]> => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "course",
    targetType: "course",
  });
  const result = await runServerEffect(listCourses({ actor }));
  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
  return result.value;
};

export const courseScope = (request: Request, assignment: string | null) => {
  if (assignment === null) {
    error(403, "The active role changed. Reopen Courses.");
  }
  return assignment;
};

export const requireCourseReader = async (request: Request) => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "course",
    targetType: "course",
  });
  return actor;
};
