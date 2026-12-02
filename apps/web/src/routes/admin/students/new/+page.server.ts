import {
  listStudentOptions,
  saveStudent,
  studentFormSchema,
} from "@catalyst-v2/core/students";
import { error, fail, redirect } from "@sveltejs/kit";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { FormError } from "../../terms/form-action.js";
import type { Actions, PageServerLoad } from "./$types";

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

export const load: PageServerLoad = async ({ request }) => {
  const { actor } = await requireAdmin(request.headers);
  const result = await runServerEffect(listStudentOptions({ actor }));
  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
  return {
    options: result.value,
    values: {
      email: "",
      extensionName: "",
      firstName: "",
      middleName: "",
      programId: "",
      sectionCourseId: "",
      studentId: "",
      surname: "",
      yearLevel: "",
    },
  };
};

export const actions: Actions = {
  default: async (event) => {
    const { actor } = await requireAdmin(event.request.headers);
    const form = await event.request.formData();
    const values = {
      email: field(form, "email"),
      extensionName: field(form, "extensionName"),
      firstName: field(form, "firstName"),
      middleName: field(form, "middleName"),
      programId: field(form, "programId"),
      sectionCourseId: field(form, "sectionCourseId"),
      studentId: field(form, "studentId"),
      surname: field(form, "surname"),
      yearLevel: field(form, "yearLevel"),
    };
    const parsed = studentFormSchema.safeParse(values);
    if (!parsed.success) {
      return fail(400, {
        error: null,
        errors: z.flattenError(parsed.error).fieldErrors,
        values,
      } satisfies FormError<typeof values>);
    }

    const result = await runServerEffect(
      saveStudent({ actor, ...parsed.data })
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(feedback.saveStudent.failure, {
          "field error": appErrorMessage(result.error),
        }),
        values,
      } satisfies FormError<typeof values>);
    }
    setFlash(event.cookies, feedback.saveStudent.success);
    redirect(303, "/admin/students");
  },
};
