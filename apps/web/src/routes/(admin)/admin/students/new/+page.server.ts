import {
  importStatuses,
  listStudentOptions,
  saveStudent,
  studentFormSchema,
} from "@catalyst-v2/core/students";
import { fail, redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import { readOf, textOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const deferred = (async () => {
    const result = await runServerEffect(listStudentOptions({ actor }));

    return { options: readOf(result) };
  })();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const rawStatus = textOf(formData, "status") || "enrolled";
    const status = importStatuses.find((item) => item === rawStatus);

    if (status === undefined) {
      return fail(400, {
        fieldErrors: { status: "Choose a valid enrollment status." },
        error: "Choose Enrolled, Inactive, Graduated or Withdrawn.",
      });
    }

    const graduationDate = textOf(formData, "graduationDate");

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
      const detail = diagnose(decoded.error);

      return fail(400, {
        error: detail.message,
        fieldErrors: detail.fieldErrors,
      });
    }

    const result = await runServerEffect(
      saveStudent({
        actor,
        status,
        graduationDate,
        email: decoded.value.email,
        extensionName: decoded.value.extensionName ?? "",
        firstName: decoded.value.firstName,
        middleName: decoded.value.middleName ?? "",
        programId: decoded.value.programId,
        sectionCourseId: decoded.value.sectionCourseId,
        studentId: decoded.value.studentId,
        surname: decoded.value.surname,
        yearLevel: decoded.value.yearLevel,
      })
    );

    if (!result.ok) {
      const detail = diagnose(result.error);

      return fail(detail.status ?? 500, {
        error: detail.message,
        fieldErrors: detail.fieldErrors,
      });
    }

    setFlash(
      cookies,
      `Student ${decoded.value.firstName} ${decoded.value.surname} (${decoded.value.studentId}) created.`,
      {
        changes: [
          `Student ID: ${decoded.value.studentId}`,
          ...(status === "graduated" ? [`Graduated on ${graduationDate}`] : []),
          `Year level: ${decoded.value.yearLevel}`,
        ],
        title: "Student created",
      }
    );

    return redirect(307, "/admin/students");
  },
} satisfies Actions;
