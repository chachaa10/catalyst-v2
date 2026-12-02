import { listSectionCourses } from "@catalyst-v2/core/academics";
import type { SectionCourseListRow } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { requirePermission } from "#lib/server/permission.ts";

export const loadSectionCourseRows = async (
  request: Request,
  url: URL
): Promise<SectionCourseListRow[]> => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "section_course",
    targetType: "section_course",
  });
  const result = await runServerEffect(
    listSectionCourses({ actor, search: url.searchParams.get("search") ?? "" })
  );
  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
  return result.value;
};
