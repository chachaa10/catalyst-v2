import {
  createSectionCourse,
  createSectionCourseSchema,
  getCatalog,
  listAdvisers,
  listSections,
  listTerms,
} from "@catalyst-v2/core/academics";
import { fail, redirect } from "@sveltejs/kit";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { runtime } from "#lib/server/runtime.server.ts";

import type { Actions, PageServerLoad } from "./$types";

interface FormError<V> {
  error: string | null;
  errors?: Partial<Record<keyof V, string[]>>;
  values?: V;
}

const field = (form: FormData, name: string) => {
  const value = z.string().safeParse(form.get(name));

  return value.success ? value.data : "";
};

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
    sections,
    user,
    values: {
      adviserId: "",
      courseCode: "",
      sectionId: preselectedSection,
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();

    const values = {
      adviserId: field(form, "adviserId"),
      courseCode: field(form, "courseCode"),
      sectionId: field(form, "sectionId"),
    };

    const parsed = createSectionCourseSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        error: null,
        errors: z.flattenError(parsed.error).fieldErrors,
        values,
      } satisfies FormError<typeof values>);
    }

    const result = await runServerEffect(
      createSectionCourse({ ...parsed.data, actor })
    );

    if (!result.ok) {
      return fail(400, {
        error: fill(feedback.saveSectionCourse.failure, {
          "field error": appErrorMessage(result.error),
        }),
        values,
      } satisfies FormError<typeof values>);
    }

    return redirect(
      303,
      `/admin/section-courses/${result.value.id}?notice=created`
    );
  },
} satisfies Actions;
