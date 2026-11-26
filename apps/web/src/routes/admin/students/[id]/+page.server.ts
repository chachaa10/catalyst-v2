import {
  getStudent,
  listStudentOptions,
  saveStudent,
  studentFormSchema,
} from "@catalyst-v2/core/students";
import { error, fail } from "@sveltejs/kit";
import { Effect } from "effect";
import { message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { loadCan, requirePermission } from "#lib/server/permission.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, request }) => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "student",
    targetId: params.id,
    targetType: "student",
  });

  const result = await runServerEffect(
    Effect.all(
      {
        options: listStudentOptions({ actor }),
        student: getStudent({ actor, id: params.id }),
      },
      { concurrency: "unbounded" }
    )
  );

  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }

  const { options, student } = result.value;
  const can = await loadCan(actor);

  return {
    canUpdate: can("student", "update"),
    options,
    student,
    form: await superValidate(
      {
        email: student.email,
        extensionName: student.extensionName,
        firstName: student.firstName,
        middleName: student.middleName,
        programId: student.programId,
        sectionCourseId: student.sectionCourseId,
        studentId: student.studentId,
        surname: student.surname,
        yearLevel: student.yearLevel,
      },
      zod4(studentFormSchema),
      { errors: false }
    ),
  };
};

export const actions: Actions = {
  default: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    await requirePermission({
      action: "update",
      actor,
      resource: "student",
      targetId: params.id,
      targetType: "student",
    });

    const form = await superValidate(request, zod4(studentFormSchema));
    if (!form.valid) {
      return fail(400, { announce: undefined, form, notice: undefined });
    }

    const result = await runServerEffect(
      saveStudent({ actor, id: params.id, ...form.data })
    );

    if (!result.ok) {
      return message(
        form,
        fill(feedback.saveStudent.failure, {
          "field error": appErrorMessage(result.error),
        }),
        { status: appErrorStatus(result.error) as ErrorStatus }
      );
    }

    return {
      announce: feedback.saveStudent.announce,
      form,
      notice: feedback.saveStudent.success,
    };
  },
};
