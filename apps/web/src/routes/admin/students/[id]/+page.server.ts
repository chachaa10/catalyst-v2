import {
  assignSectionCourse,
  assignSectionCourseSchema,
  sectionYearLevel,
} from "@catalyst-v2/core/academics";
import { error, fail } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";
import { Effect } from "effect";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import {
  actorIdFor,
  getPeopleOptions,
  getStudent,
  setPersonActive,
  updatePerson,
} from "#lib/server/people.server.ts";

import { runServerEffect } from "../../../../lib/server/effect-result.server";
import { updateStudentSchema } from "./schema.js";

export const load: ServerLoad = async (event) => {
  const id = event.params.id ?? "";
  const [student, options] = await Promise.all([
    getStudent(id),
    getPeopleOptions(),
  ]);
  if (!student) {
    throw error(404, "Student not found");
  }
  const programCode =
    options.programs.find(
      (program: { code: string }) =>
        program.code.toUpperCase() === student.program
    )?.code ?? "";
  const updateForm = await superValidate(
    {
      email: student.email ?? "",
      extensionName: student.extensionName ?? "",
      firstName: student.firstName ?? "",
      lastName: student.surname ?? "",
      middleName: student.middleName ?? "",
      program: programCode,
      yearLevel: String(student.yearLevelNumber),
    },
    zod4(updateStudentSchema)
  );
  const sectionOptions = options.sections
    .filter(
      (section) =>
        section.program === student.program &&
        section.termState === "active" &&
        sectionYearLevel(section.code) === student.yearLevelNumber
    )
    .flatMap((section) =>
      section.courses.map((course) => ({
        adviserName: course.adviserName,
        id: course.id,
        label: `${section.code} / ${course.code} — ${course.name}`,
      }))
    );
  return { options, sectionOptions, student, updateForm };
};

export const actions: Actions = {
  assignSection: async (event) => {
    const { actor } = await requireAdmin(event.request.headers);
    const formData = await event.request.formData();
    const parsed = assignSectionCourseSchema.safeParse({
      sectionCourseId: String(formData.get("sectionCourseId") ?? ""),
    });
    if (!parsed.success) {
      return fail(400, {
        assignMessage:
          parsed.error.issues[0]?.message ?? "Select a section course.",
      });
    }

    const result = await runServerEffect(
      assignSectionCourse({
        actor,
        profileId: event.params.id ?? "",
        sectionCourseId: parsed.data.sectionCourseId,
      })
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        assignMessage: appErrorMessage(result.error),
      });
    }
    return { assigned: true };
  },
  deactivate: async (event) => {
    const student = await getStudent(event.params.id ?? "");
    if (!student) {
      return fail(404, { message: "Student not found." });
    }
    if (!student.userId) {
      return fail(400, { message: "The student holds no account yet." });
    }
    const { userId } = student;
    const actorId = await actorIdFor(event.locals.session?.user.id);
    const result = await runServerEffect(
      Effect.tryPromise({
        catch: (error_) => error_,
        try: () =>
          setPersonActive({
            activate: false,
            actorId,
            id: userId,
          }),
      })
    );
    if (!result.ok) {
      return fail(400, {
        message:
          result.error instanceof Error
            ? result.error.message
            : "The account did not change.",
      });
    }
    return { success: true };
  },

  reactivate: async (event) => {
    const student = await getStudent(event.params.id ?? "");
    if (!student) {
      return fail(404, { message: "Student not found." });
    }
    if (!student.userId) {
      return fail(400, { message: "The student holds no account yet." });
    }
    const { userId } = student;
    const actorId = await actorIdFor(event.locals.session?.user.id);
    const result = await runServerEffect(
      Effect.tryPromise({
        catch: (error_) => error_,
        try: () =>
          setPersonActive({
            activate: true,
            actorId,
            id: userId,
          }),
      })
    );
    if (!result.ok) {
      return fail(400, {
        message:
          result.error instanceof Error
            ? result.error.message
            : "The account did not change.",
      });
    }
    return { success: true };
  },

  update: async (event) => {
    const updateForm = await superValidate(
      event.request,
      zod4(updateStudentSchema)
    );
    if (!updateForm.valid) {
      return fail(400, { updateForm });
    }
    const actorId = await actorIdFor(event.locals.session?.user.id);
    const result = await runServerEffect(
      Effect.tryPromise({
        catch: (error_) => error_,
        try: () =>
          updatePerson({
            actorId,
            email: updateForm.data.email,
            extensionName: updateForm.data.extensionName,
            firstName: updateForm.data.firstName,
            id: event.params.id ?? "",
            lastName: updateForm.data.lastName,
            middleName: updateForm.data.middleName,
            programCode: updateForm.data.program,
            yearLevel: Number(updateForm.data.yearLevel),
          }),
      })
    );
    if (!result.ok) {
      return message(
        updateForm,
        result.error instanceof Error
          ? result.error.message
          : "The record did not save.",
        { status: 400 }
      );
    }
    return { success: true };
  },
};
