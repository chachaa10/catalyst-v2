import {
  createSectionCourse,
  createSectionCourseSchema,
  getCatalog,
  listAdvisers,
  listSections,
  listTerms,
} from "@catalyst-v2/core/academics";
import { fail, redirect } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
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
  return { advisers, catalog, preselectedSection, sections, user };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const values = {
      adviserId: String(form.get("adviserId") ?? ""),
      courseCode: String(form.get("courseCode") ?? ""),
      sectionId: String(form.get("sectionId") ?? ""),
    };
    const parsed = createSectionCourseSchema.safeParse(values);
    if (!parsed.success) {
      return fail(400, {
        message:
          parsed.error.issues[0]?.message ?? "Check the form and try again.",
        values,
      });
    }

    try {
      const course = await runtime.runPromise(
        createSectionCourse({ ...parsed.data, actor })
      );
      redirect(303, `/admin/section-courses/${course.id}`);
    } catch (error_) {
      return fail(appErrorStatus(error_), {
        message: appErrorMessage(error_),
        values,
      });
    }
  },
} satisfies Actions;
