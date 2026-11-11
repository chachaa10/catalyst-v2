import { createTerm, createTermSchema } from "@catalyst-v2/core/academics";
import { fail, redirect } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions } from "./$types";

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const values = {
      code: String(form.get("code") ?? ""),
      endsAt: String(form.get("endsAt") ?? ""),
      name: String(form.get("name") ?? ""),
      startsAt: String(form.get("startsAt") ?? ""),
      state: String(form.get("state") ?? "planned"),
    };
    const parsed = createTermSchema.safeParse(values);
    if (!parsed.success) {
      return fail(400, {
        message:
          parsed.error.issues[0]?.message ?? "Check the form and try again.",
        values,
      });
    }

    try {
      const term = await runtime.runPromise(
        createTerm({ ...parsed.data, actor })
      );
      redirect(303, `/admin/terms/${term.id}`);
    } catch (error_) {
      return fail(appErrorStatus(error_), {
        message: appErrorMessage(error_),
        values,
      });
    }
  },
} satisfies Actions;
