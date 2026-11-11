import {
  createSection,
  createSectionSchema,
  listTerms,
  PROGRAMS,
} from "@catalyst-v2/core/academics";
import { fail, redirect } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ request }) => {
  const { actor, user } = await requireAdmin(request.headers);
  const terms = await runtime.runPromise(
    listTerms({ actor, search: "", state: "all" })
  );
  return { programs: PROGRAMS, terms, user };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const values = {
      code: String(form.get("code") ?? ""),
      programCode: String(form.get("programCode") ?? ""),
      termCode: String(form.get("termCode") ?? ""),
    };
    const parsed = createSectionSchema.safeParse(values);
    if (!parsed.success) {
      return fail(400, {
        message:
          parsed.error.issues[0]?.message ?? "Check the form and try again.",
        values,
      });
    }

    try {
      const section = await runtime.runPromise(
        createSection({ ...parsed.data, actor })
      );
      redirect(303, `/admin/sections/${section.id}`);
    } catch (error_) {
      return fail(appErrorStatus(error_), {
        message: appErrorMessage(error_),
        values,
      });
    }
  },
} satisfies Actions;
