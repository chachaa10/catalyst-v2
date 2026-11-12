import { error, fail } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";

import {
  actorIdFor,
  getPeopleOptions,
  getStudent,
  setPersonActive,
  updatePerson,
} from "#lib/server/people.server.ts";

const text = (data: FormData, name: string) =>
  String(data.get(name) ?? "").trim();

export const load: ServerLoad = async (event) => {
  const id = event.params.id ?? "";
  const [student, options] = await Promise.all([
    getStudent(id),
    getPeopleOptions(),
  ]);
  if (!student) {
    throw error(404, "Student not found");
  }
  return { options, student };
};

export const actions: Actions = {
  deactivate: async (event) => {
    const student = await getStudent(event.params.id ?? "");
    if (!student) {
      return fail(404, { message: "Student not found." });
    }
    const actorId = await actorIdFor(event.locals.session?.user.id);
    try {
      await setPersonActive({
        activate: false,
        actorId,
        id: student.userId,
        role: "student",
      });
      return { success: true };
    } catch (error_) {
      return fail(400, {
        message:
          error_ instanceof Error
            ? error_.message
            : "The account did not change.",
      });
    }
  },

  reactivate: async (event) => {
    const student = await getStudent(event.params.id ?? "");
    if (!student) {
      return fail(404, { message: "Student not found." });
    }
    const actorId = await actorIdFor(event.locals.session?.user.id);
    try {
      await setPersonActive({
        activate: true,
        actorId,
        id: student.userId,
        role: "student",
      });
      return { success: true };
    } catch (error_) {
      return fail(400, {
        message:
          error_ instanceof Error
            ? error_.message
            : "The account did not change.",
      });
    }
  },

  update: async (event) => {
    const data = await event.request.formData();
    const actorId = await actorIdFor(event.locals.session?.user.id);
    try {
      await updatePerson({
        actorId,
        email: text(data, "email"),
        extensionName: text(data, "extensionName"),
        firstName: text(data, "firstName"),
        id: event.params.id ?? "",
        lastName: text(data, "lastName"),
        middleName: text(data, "middleName"),
        programCode: text(data, "program"),
        role: "student",
        yearLevel: Math.trunc(Number(text(data, "yearLevel"))),
      });
      return { success: true };
    } catch (error_) {
      return fail(400, {
        message:
          error_ instanceof Error ? error_.message : "The record did not save.",
      });
    }
  },
};
