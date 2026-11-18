import { createTerm, createTermSchema } from "@catalyst-v2/core/academics";
import { fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { feedback, fill } from "../../../../lib/feedback/register.js";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runServerEffect } from "../../../../lib/server/effect-result.server";
import { requirePermission } from "../../../../lib/server/permission.js";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ request }) => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "create",
    actor,
    resource: "term",
    targetType: "term",
  });

  return { form: await superValidate(zod4(createTermSchema)) };
};

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    await requirePermission({
      action: "create",
      actor,
      resource: "term",
      targetType: "term",
    });

    const form = await superValidate(request, zod4(createTermSchema));
    if (!form.valid) {
      return fail(400, { form });
    }

    const result = await runServerEffect(createTerm({ ...form.data, actor }));

    if (!result.ok) {
      return message(
        form,
        fill(feedback.saveTerm.failure, {
          "field error": appErrorMessage(result.error),
        }),
        { status: appErrorStatus(result.error) }
      );
    }

    redirect(303, `/admin/terms/${result.value.id}?saved=1`);
  },
} satisfies Actions;
