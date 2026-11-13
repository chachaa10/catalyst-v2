import { createTerm, createTermSchema } from "@catalyst-v2/core/academics";
import { fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import {
  appErrorMessage,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async () => ({
  form: await superValidate(zod4(createTermSchema)),
});

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await superValidate(request, zod4(createTermSchema));
    if (!form.valid) {
      return fail(400, { form });
    }
    try {
      const term = await runtime.runPromise(
        createTerm({ ...form.data, actor })
      );
      redirect(303, `/admin/terms/${term.id}`);
    } catch (error_) {
      return message(form, appErrorMessage(error_), { status: 400 });
    }
  },
} satisfies Actions;
