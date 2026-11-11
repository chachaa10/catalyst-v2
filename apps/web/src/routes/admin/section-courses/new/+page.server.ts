import {
  createSectionCourse,
  createSectionCourseSchema,
  getCatalog,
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
  const catalog = await runtime.runPromise(getCatalog({ actor }));
  const terms = await runtime.runPromise(
    listTerms({ actor, search: "", state: "all" })
  );
  const activeTerm = terms.find((term) => term.state === "active");
  const sections = await runtime.runPromise(
    listSections({
      actor,
      programCode: "",
      search: "",
      termCode: activeTerm?.code ?? "",
    })
  );
  return { catalog, preselectedSection, sections, user };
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
