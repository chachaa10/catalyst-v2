import { getSection, listSections } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runtime } from "../../../lib/server/runtime.server";
import type { PageServerLoad } from "./$types";

export const load = (async ({ request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);
  const search = url.searchParams.get("search") ?? "";

  try {
    const sections = await runtime.runPromise(
      listSections({ actor, programCode: "", search, termCode: "" })
    );
    const details = await Promise.all(
      sections.map((section) =>
        runtime.runPromise(getSection({ actor, id: section.id }))
      )
    );
    const courses = details.flatMap((detail) =>
      detail === null
        ? []
        : detail.courses.map((course) => ({
            ...course,
            programCode: detail.programCode,
            termCode: detail.termCode,
          }))
    );
    return { actor, courses, search, user };
  } catch (error_) {
    error(500, appErrorMessage(error_));
  }
}) satisfies PageServerLoad;
