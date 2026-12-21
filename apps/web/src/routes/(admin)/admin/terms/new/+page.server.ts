import { createTerm, createTermSchema } from "@catalyst-v2/core/academics";
import { fail, redirect } from "@sveltejs/kit";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { requirePermission } from "#lib/server/permission.ts";

import type { Actions, PageServerLoad } from "./$types";

interface FormError<T> {
  error: string | null;
  errors?: Partial<Record<keyof T, string[]>> | undefined;
  values: T;
}

const isTextField = (value: unknown): value is string =>
  typeof value === "string";

const field = (form: FormData, name: string) => {
  const value = form.get(name);

  return isTextField(value) ? value : "";
};

export const load: PageServerLoad = async ({ request }) => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "create",
    actor,
    resource: "term",
    targetType: "term",
  });

  return {
    values: { code: "", endsAt: "", name: "", startsAt: "" },
  };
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

    const form = await request.formData();

    const values = {
      code: field(form, "code"),
      endsAt: field(form, "endsAt"),
      name: field(form, "name"),
      startsAt: field(form, "startsAt"),
    };

    const parsed = createTermSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        error: null,
        errors: z.flattenError(parsed.error).fieldErrors,
        values,
      } satisfies FormError<typeof values>);
    }

    const result = await runServerEffect(createTerm({ ...parsed.data, actor }));

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(feedback.saveTerm.failure, {
          "field error": appErrorMessage(result.error),
        }),
        values,
      } satisfies FormError<typeof values>);
    }

    return redirect(303, `/admin/terms/${result.value.id}?saved=1`);
  },
} satisfies Actions;
