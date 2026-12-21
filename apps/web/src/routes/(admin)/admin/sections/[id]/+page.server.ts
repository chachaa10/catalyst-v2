import {
  getSection,
  updateSection,
  updateSectionSchema,
} from "@catalyst-v2/core/academics";
import { error, fail, redirect } from "@sveltejs/kit";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

interface FormError<T> {
  error: string | null;
  errors?: Partial<Record<keyof T, string[]>> | undefined;
  values: T;
}

const field = (form: FormData, name: string) => {
  const value = z.string().safeParse(form.get(name));

  return value.success ? value.data : "";
};

const entry = feedback.saveSection;

export const load = (async ({ params, request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);

  const result = await runServerEffect(getSection({ actor, id: params.id }));

  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }

  const section = result.value;

  if (!section) {
    error(404, "Section not found.");
  }

  return {
    actor,
    section,
    user,
    values: { code: section.code },
    notice: url.searchParams.get("notice"),
  };
}) satisfies PageServerLoad;

export const actions = {
  update: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const values = { code: field(form, "code") };
    const parsed = updateSectionSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        error: null,
        errors: z.flattenError(parsed.error).fieldErrors,
        values,
      } satisfies FormError<typeof values>);
    }

    const result = await runServerEffect(
      updateSection({ ...parsed.data, actor, id: params.id })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(entry.failure, {
          "field error": appErrorMessage(result.error),
        }),
        values,
      } satisfies FormError<typeof values>);
    }

    return redirect(303, `/admin/sections/${params.id}?notice=saved`);
  },
} satisfies Actions;
