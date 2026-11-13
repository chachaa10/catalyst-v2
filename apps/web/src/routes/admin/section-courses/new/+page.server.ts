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

import {
  appErrorMessage,
  requireAdmin,
} from "../../../../lib/server/admin.server";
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
    try {
      const course = await runtime.runPromise(
        createSectionCourse({ ...form.data, actor })
      );
      redirect(303, `/admin/section-courses/${course.id}`);
    } catch (error_) {
      return message(form, appErrorMessage(error_), { status: 400 });
    }
  },
} satisfies Actions;
