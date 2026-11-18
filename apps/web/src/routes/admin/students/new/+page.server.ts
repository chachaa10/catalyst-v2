import {
  listStudentOptions,
  saveStudent,
  studentFormSchema,
} from "@catalyst-v2/core/students";
import { error, fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ request }) => {
  const { actor } = await requireAdmin(request.headers);
  const result = await runServerEffect(listStudentOptions({ actor }));
  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
  return {
    form: await superValidate(zod4(studentFormSchema)),
    options: result.value,
  };
};

export const actions: Actions = {
  default: async (event) => {
    const form = await superValidate(event.request, zod4(studentFormSchema));
    if (!form.valid) {
      return fail(400, { form });
    }
    const { actor } = await requireAdmin(event.request.headers);
    const result = await runServerEffect(saveStudent({ actor, ...form.data }));
    if (!result.ok) {
      return message(form, appErrorMessage(result.error), {
        status: appErrorStatus(result.error) as ErrorStatus,
      });
    }
    setFlash(event.cookies);
    redirect(303, "/admin/students");
  },
};
