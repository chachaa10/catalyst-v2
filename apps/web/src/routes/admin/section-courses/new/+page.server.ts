import {
  createSectionCourse,
  createSectionCourseSchema,
  getCatalog,
  listAdvisers,
  listSections,
  listTerms,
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

export const load = (async ({ request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);
  const preselectedSection = url.searchParams.get("section") ?? "";

  const [advisers, catalog, terms] = await Promise.all([
    runtime.runPromise(listAdvisers({ actor })),
    runtime.runPromise(getCatalog({ actor })),
    runtime.runPromise(listTerms({ actor, search: "", state: "all" })),
  ]);
  const activeTerm = terms.find((term) => term.state === "active");
  const sections = await runtime.runPromise(
    listSections({
      actor,
      programCode: "",
      search: "",
      termCode: activeTerm?.code ?? "",
    })
  );

  return {
    advisers,
    catalog,
    form: await superValidate(
      { sectionId: preselectedSection },
      zod4(createSectionCourseSchema),
      { errors: false }
    ),
    sections,
    user,
  };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await superValidate(request, zod4(createSectionCourseSchema));
    if (!form.valid) {
      return fail(400, { announce: undefined, form, notice: undefined });
    }

    const result = await runServerEffect(
      createSectionCourse({ ...form.data, actor })
    );

    if (!result.ok) {
      return message(
        form,
        fill(feedback.saveSectionCourse.failure, {
          "field error": appErrorMessage(result.error),
        }),
        { status: 400 }
      );
    }

    redirect(303, `/admin/section-courses/${result.value.id}?notice=created`);
  },
} satisfies Actions;
