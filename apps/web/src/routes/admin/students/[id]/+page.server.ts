import {
  getStudent,
  listStudentOptions,
  saveStudent,
  studentFormSchema,
} from "@catalyst-v2/core/students";
import type { StudentDetail, StudentOptions } from "@catalyst-v2/core/students";
import { error, fail } from "@sveltejs/kit";
import { Effect, Schema } from "effect";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { loadCan, requirePermission } from "#lib/server/permission.ts";

import type { Actions, PageServerLoad } from "./$types";

interface FormError<Values> {
  readonly error?: string | null;
  readonly errors?: Record<string, string[] | undefined>;
  readonly message?: string;
  readonly values: Values;
}

const isText = (value: unknown): value is string =>
  Schema.is(Schema.String)(value);

const studentOptionsSchema = Schema.Struct({
  institutionId: Schema.String,
  programs: Schema.Array(
    Schema.Struct({
      code: Schema.String,
      id: Schema.String,
      name: Schema.String,
      ojtStartYear: Schema.Finite,
    })
  ),
  sectionCourses: Schema.Array(
    Schema.Struct({
      courseCode: Schema.String,
      id: Schema.String,
      programId: Schema.String,
      sectionCode: Schema.String,
      termId: Schema.String,
      yearLevel: Schema.Finite,
    })
  ),
});

const studentDetailSchema = Schema.Struct({
  accountState: Schema.String,
  email: Schema.String,
  extensionName: Schema.String,
  firstName: Schema.String,
  id: Schema.String,
  middleName: Schema.String,
  name: Schema.String,
  placementState: Schema.String,
  programCode: Schema.String,
  programId: Schema.String,
  sectionCode: Schema.String,
  sectionCourse: Schema.String,
  sectionCourseId: Schema.String,
  studentId: Schema.String,
  surname: Schema.String,
  userId: Schema.NullOr(Schema.String),
  yearLevel: Schema.Finite,
});

const isStudentLoad = (
  value: unknown
): value is { options: StudentOptions; student: StudentDetail } =>
  Schema.is(
    Schema.Struct({
      options: studentOptionsSchema,
      student: studentDetailSchema,
    })
  )(value);

const field = (form: FormData, name: string) => {
  const value = form.get(name);

  return isText(value) ? value : "";
};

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

  const raw: unknown = result.value;

  if (!isStudentLoad(raw)) {
    error(500, "Student data is invalid.");
  }

  const { options, student } = raw;
  const can = loadCan(actor);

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

    const savedValues = {
      ...parsed.data,
      yearLevel: String(parsed.data.yearLevel),
    } satisfies Record<keyof typeof values, string>;

    const fieldKeys = [
      "email",
      "extensionName",
      "firstName",
      "middleName",
      "programId",
      "sectionCourseId",
      "studentId",
      "surname",
      "yearLevel",
    ] as const;

    const same = fieldKeys.every((key) => values[key] === savedValues[key]);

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
