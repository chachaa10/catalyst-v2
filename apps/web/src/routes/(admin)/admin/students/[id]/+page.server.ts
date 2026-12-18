import {
  getStudent,
  listStudentOptions,
  saveStudent,
  studentFormSchema,
} from "@catalyst-v2/core/students";
import { fail, redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import { failWith, readOf, textOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { humanizeError } from "#lib/server/error-message.server.ts";
import { flashDiffs, setFlash } from "#lib/server/flash.server.ts";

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
      Schema.decodeEffect(studentFormSchema, { errors: "all" })({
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
      return fail(400, { error: humanizeError(decoded.error) });
    }

    const before = await runServerEffect(getStudent({ actor, id: params.id }));

    if (!before.ok) {
      return failWith(before.error);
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

    const changes = before.ok
      ? flashDiffs([
          ["First name", before.value.firstName, decoded.value.firstName],
          ["Surname", before.value.surname, decoded.value.surname],
          ["Student ID", before.value.studentId, decoded.value.studentId],
          ["Email", before.value.email, decoded.value.email],
          ["Year level", before.value.yearLevel, decoded.value.yearLevel],
        ])
      : [];

    setFlash(
      cookies,
      changes.length > 0
        ? `Student ${decoded.value.firstName} ${decoded.value.surname} (${decoded.value.studentId}) updated.`
        : `Student ${decoded.value.firstName} ${decoded.value.surname} (${decoded.value.studentId}) saved with no changes.`,
      { changes, title: "Student updated" }
    );

    return redirect(307, "/admin/students");
  },
} satisfies Actions;
