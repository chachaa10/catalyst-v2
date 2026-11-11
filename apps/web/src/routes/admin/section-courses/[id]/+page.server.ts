import {
  getSectionCourse,
  reassignAdviser,
  reassignAdviserSchema,
} from "@catalyst-v2/core/academics";
import { error, fail, redirect } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ params, request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  try {
    const course = await runtime.runPromise(
      getSectionCourse({ actor, id: params.id })
    );
    if (!course) {
      error(404, "Section course not found.");
    }
    return { actor, course, user };
  } catch (error_) {
    error(500, appErrorMessage(error_));
  }
}) satisfies PageServerLoad;

export const actions = {
  reassign: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const values = {
      adviserId: String(form.get("adviserId") ?? ""),
      reason: String(form.get("reason") ?? ""),
    };
    const parsed = reassignAdviserSchema.safeParse(values);
    if (!parsed.success) {
      return fail(400, {
        message:
          parsed.error.issues[0]?.message ?? "Check the form and try again.",
      });
    }

    try {
      await runtime.runPromise(
        reassignAdviser({ ...parsed.data, actor, id: params.id })
      );
      redirect(303, `/admin/section-courses/${params.id}`);
    } catch (error_) {
      return fail(appErrorStatus(error_), {
        message: appErrorMessage(error_),
      });
    }
  },
} satisfies Actions;
