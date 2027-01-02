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

import { readOf, textOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { decide, field } from "#lib/server/flash.server.ts";
import { ENV } from "@/env.server";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const studentId = params.id;

  const deferred = (async () => {
    const [studentResult, optionsResult] = await Promise.all([
      runServerEffect(getStudent({ actor, id: studentId })),
      runServerEffect(listStudentOptions({ actor })),
    ]);

    return { options: readOf(optionsResult), student: readOf(studentResult) };
  })();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const reason = textOf(formData, "reason");
    const source = textOf(formData, "source");
    const graduationDate = textOf(formData, "graduationDate");
    const rawStatus = textOf(formData, "status") || "enrolled";
    const status = importStatuses.find((item) => item === rawStatus);

    if (status === undefined) {
      return fail(400, {
        error: "Choose Enrolled, Inactive, Graduated or Withdrawn.",
        fieldErrors: { status: "Choose a valid enrollment status." },
        reason,
        source,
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
      const failure = diagnose(decoded.error);

      return fail(failure.status ?? 400, {
        error: failure.message,
        fieldErrors: failure.fieldErrors ?? {},
        reason,
        source,
      });
    }

    const outcome = await runServerEffect(
      decide({
        before: Effect.asSome(getStudent({ actor, id: params.id })),
        changes: (before: StudentDetail, after: StudentFormPayload) => [
          field("First name", before.firstName, after.firstName),
          field("Middle name", before.middleName, after.middleName),
          field("Surname", before.surname, after.surname),
          field("Extension name", before.extensionName, after.extensionName),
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
            baseUrl: ENV.BETTER_AUTH_URL,
            correctionReason: reason,
            correctionSource: source,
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
      const failure = diagnose(outcome.error);

      return fail(failure.status ?? 500, {
        error: failure.message,
        fieldErrors: failure.fieldErrors ?? {},
        reason,
        source,
      });
    }

    return redirect(307, "/admin/students");
  },
} satisfies Actions;
