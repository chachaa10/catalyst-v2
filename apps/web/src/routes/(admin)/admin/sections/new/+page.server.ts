import {
  createSection,
  createSectionSchema,
  listTerms,
  PROGRAMS,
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

export const load = (async ({ request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  const terms = await runtime.runPromise(
    listTerms({ actor, search: "", state: "all" })
  );

  const activeTerm = terms.find((term) => term.state === "active");

  return {
    programs: PROGRAMS,
    terms,
    user,
    values: { code: "", programCode: "", termCode: activeTerm?.code ?? "" },
  };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();

    const values = {
      code: field(form, "code"),
      programCode: field(form, "programCode"),
      termCode: field(form, "termCode"),
    };

    const parsed = createSectionSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        error: null,
        errors: z.flattenError(parsed.error).fieldErrors,
        values,
      } satisfies FormError<typeof values>);
    }

    const result = await runServerEffect(
      createSection({ ...parsed.data, actor })
    );

    if (!result.ok) {
      return fail(400, {
        error: fill(feedback.saveSection.failure, {
          "field error": appErrorMessage(result.error),
        }),
        values,
      } satisfies FormError<typeof values>);
    }

    return redirect(303, `/admin/sections/${result.value.id}?notice=saved`);
  },
} satisfies Actions;
