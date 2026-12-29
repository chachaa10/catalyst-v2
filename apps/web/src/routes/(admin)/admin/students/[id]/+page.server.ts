import type {
  StudentDetail,
  StudentFormPayload,
} from "@catalyst-v2/core/students";
import {
  getStudent,
  importStatuses,
  listStudentOptions,
  saveStudent,
  studentFormSchema,
} from "@catalyst-v2/core/students";
import { fail, redirect } from "@sveltejs/kit";
import { Effect, Schema } from "effect";

import { failWith, readOf, textOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { humanizeError } from "#lib/server/error-message.server.ts";
import { decide, field } from "#lib/server/flash.server.ts";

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

    const graduationDate = textOf(formData, "graduationDate");
    const rawStatus = textOf(formData, "status") || "enrolled";
    const status = importStatuses.find((item) => item === rawStatus);

    if (status === undefined) {
      return fail(400, {
        error: "Choose Enrolled, Inactive, Graduated or Withdrawn.",
      });
    }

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

    const outcome = await runServerEffect(
      decide({
        before: Effect.asSome(getStudent({ actor, id: params.id })),
        changes: (before: StudentDetail, after: StudentFormPayload) => [
          field("First name", before.firstName, after.firstName),
          field("Surname", before.surname, after.surname),
          field("Student ID", before.studentId, after.studentId),
          field("Email", before.email, after.email),
          field("Year level", before.yearLevel, after.yearLevel),
          field("Enrollment status", before.enrollmentStatus, status),
          field(
            "Official graduation date",
            before.graduationDate ?? "",
            graduationDate
          ),
          field(
            "Section course",
            before.sectionCourseId,
            after.sectionCourseId
          ),
        ],
        cookies,
        noChangesText: (after: StudentFormPayload) =>
          `Student ${after.firstName} ${after.surname} (${after.studentId}) saved with no changes.`,
        text: (after: StudentFormPayload) =>
          `Student ${after.firstName} ${after.surname} (${after.studentId}) updated.`,
        title: "Student updated",
        write: Effect.map(
          saveStudent({
            actor,
            email: decoded.value.email,
            extensionName: decoded.value.extensionName ?? "",
            firstName: decoded.value.firstName,
            id: params.id,
            middleName: decoded.value.middleName ?? "",
            programId: decoded.value.programId,
            sectionCourseId: decoded.value.sectionCourseId,
            graduationDate,
            status,
            studentId: decoded.value.studentId,
            surname: decoded.value.surname,
            yearLevel: decoded.value.yearLevel,
          }),
          () => decoded.value
        ),
      })
    );

    if (!outcome.ok) {
      return failWith(outcome.error);
    }

    return redirect(307, "/admin/students");
  },
} satisfies Actions;
