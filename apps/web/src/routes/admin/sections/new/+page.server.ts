import {
  createSection,
  createSectionSchema,
  listTerms,
  PROGRAMS,
} from "@catalyst-v2/core/academics";
import { fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { feedback, fill } from "../../../../lib/feedback/register.js";
import {
  appErrorMessage,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runServerEffect } from "../../../../lib/server/effect-result.server";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  const terms = await runtime.runPromise(
    listTerms({ actor, search: "", state: "all" })
  );
  const activeTerm = terms.find((term) => term.state === "active");

  return {
    form: await superValidate(
      { termCode: activeTerm?.code ?? "" },
      zod4(createSectionSchema),
      { errors: false }
    ),
    programs: PROGRAMS,
    terms,
    user,
  };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await superValidate(request, zod4(createSectionSchema));
    if (!form.valid) {
      return fail(400, { announce: undefined, form, notice: undefined });
    }

    const result = await runServerEffect(
      createSection({ ...form.data, actor })
    );

    if (!result.ok) {
      return message(
        form,
        fill(feedback.saveSection.failure, {
          "field error": appErrorMessage(result.error),
        }),
        { status: 400 }
      );
    }

    redirect(303, `/admin/sections/${result.value.id}?notice=saved`);
  },
} satisfies Actions;
