import {
  createSectionCourse,
  createSectionCourseSchema,
  getCatalog,
  listAdvisers,
  listSections,
  listTerms,
} from "@catalyst-v2/core/academics";
import { error, fail, redirect } from "@sveltejs/kit";
import { Effect } from "effect";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import {
  appErrorMessage,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runServerEffect } from "../../../../lib/server/effect-result.server";
import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);
  const preselectedSection = url.searchParams.get("section") ?? "";

  const result = await runServerEffect(
    Effect.gen(function* loadSectionCourseFormData() {
      const { advisers, catalog, terms } = yield* Effect.all(
        {
          advisers: listAdvisers({ actor }),
          catalog: getCatalog({ actor }),
          terms: listTerms({ actor, search: "", state: "all" }),
        },
        { concurrency: "unbounded" }
      );
      const activeTerm = terms.find((term) => term.state === "active");
      const sections = yield* listSections({
        actor,
        programCode: "",
        search: "",
        termCode: activeTerm?.code ?? "",
      });
      return { advisers, catalog, sections };
    })
  );

  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }

  const { advisers, catalog, sections } = result.value;

  return {
    advisers,
    catalog,
    form: await superValidate(
      { sectionId: preselectedSection },
      zod4(createSectionCourseSchema)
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
      return fail(400, { form });
    }

    const result = await runServerEffect(
      createSectionCourse({ ...form.data, actor })
    );

    if (!result.ok) {
      return message(form, appErrorMessage(result.error), { status: 400 });
    }

    redirect(303, `/admin/section-courses/${result.value.id}`);
  },
} satisfies Actions;
