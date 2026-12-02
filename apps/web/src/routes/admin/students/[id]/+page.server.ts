import {
  getStudent,
  listStudentOptions,
  saveStudent,
  studentFormSchema,
} from "@catalyst-v2/core/students";
import { error, fail } from "@sveltejs/kit";
import { Effect } from "effect";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { loadCan, requirePermission } from "#lib/server/permission.ts";

import type { FormError } from "../../terms/form-action.js";
import type { Actions, PageServerLoad } from "./$types";

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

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
    values: {
      email: student.email,
      extensionName: student.extensionName,
      firstName: student.firstName,
      middleName: student.middleName,
      programId: student.programId,
      sectionCourseId: student.sectionCourseId,
      studentId: student.studentId,
      surname: student.surname,
      yearLevel: String(student.yearLevel),
    },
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

    const form = await request.formData();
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
      saveStudent({ actor, id: params.id, ...parsed.data })
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(feedback.saveStudent.failure, {
          "field error": appErrorMessage(result.error),
        }),
        values,
      } satisfies FormError<typeof values>);
    }

    // No value changed. Report the unchanged outcome and let the client leave
    // its cached view alone.
    const same = Object.entries(values).every(([key, value]) => {
      const saved = value;
      return (
        saved ===
        (key === "yearLevel"
          ? String(parsed.data.yearLevel)
          : parsed.data[key as keyof typeof parsed.data])
      );
    });
    return {
      announce: same
        ? "Student unchanged. No changes made."
        : feedback.saveStudent.announce,
      notice: same
        ? "Student unchanged. No changes made."
        : feedback.saveStudent.success,
      unchanged: same,
    };
  },
};
