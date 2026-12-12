import {
  getStudent,
  listStudentOptions,
  saveStudent,
  studentFormSchema,
} from "@catalyst-v2/core/students";
import { redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import { failWith, readOf, textOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const [studentResult, optionsResult] = await Promise.all([
    runServerEffect(getStudent({ actor, id: params.id })),
    runServerEffect(listStudentOptions({ actor })),
  ]);

  return { options: readOf(optionsResult), student: readOf(studentResult) };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeEffect(studentFormSchema)({
        email: textOf(formData, "email"),
        extensionName: textOf(formData, "extensionName"),
        firstName: textOf(formData, "firstName"),
        middleName: textOf(formData, "middleName"),
        programId: textOf(formData, "programId"),
        sectionCourseId: textOf(formData, "sectionCourseId"),
        studentId: textOf(formData, "studentId"),
        surname: textOf(formData, "surname"),
        yearLevel: textOf(formData, "yearLevel"),
      })
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      saveStudent({
        actor,
        email: decoded.value.email,
        extensionName: decoded.value.extensionName ?? "",
        firstName: decoded.value.firstName,
        id: params.id,
        middleName: decoded.value.middleName ?? "",
        programId: decoded.value.programId,
        sectionCourseId: decoded.value.sectionCourseId,
        studentId: decoded.value.studentId,
        surname: decoded.value.surname,
        yearLevel: decoded.value.yearLevel,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Student saved.");

    return redirect(307, "/admin/students");
  },
} satisfies Actions;
