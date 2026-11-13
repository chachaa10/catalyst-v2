import {
  bulkReassignAdvisersSchema,
  getSection,
  listAdvisers,
  listSections,
  reassignAdvisers,
} from "@catalyst-v2/core/academics";
import { error, fail } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runtime } from "../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);
  const search = url.searchParams.get("search") ?? "";

  try {
    const sections = await runtime.runPromise(
      listSections({ actor, programCode: "", search, termCode: "" })
    );
    const advisers = await runtime.runPromise(listAdvisers({ actor }));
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
    return { actor, advisers, courses, search, user };
  } catch (error_) {
    error(500, appErrorMessage(error_));
  }
}) satisfies PageServerLoad;

export const actions = {
  bulkAssign: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const ids = form
      .getAll("ids")
      .filter((value): value is string => typeof value === "string");
    const parsed = bulkReassignAdvisersSchema.safeParse({
      adviserId: String(form.get("adviserId") ?? ""),
      ids,
      reason: String(form.get("reason") ?? ""),
    });
    if (!parsed.success) {
      return fail(400, {
        bulkResult: null,
        message: parsed.error.issues[0]?.message ?? "Check the form.",
      });
    }
    try {
      const bulkResult = await runtime.runPromise(
        reassignAdvisers({ ...parsed.data, actor })
      );
      return { bulkResult };
    } catch (error_) {
      return fail(appErrorStatus(error_), {
        bulkResult: null,
        message: appErrorMessage(error_),
      });
    }
  },
} satisfies Actions;

