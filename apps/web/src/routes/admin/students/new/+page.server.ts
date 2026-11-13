import { fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import {
  actorIdFor,
  createPerson,
  getPeopleOptions,
} from "#lib/server/people.server.ts";

import type { Actions, PageServerLoad } from "./$types.js";
import { createStudentSchema } from "./schema.js";

export const load: PageServerLoad = async () => ({
  form: await superValidate(zod4(createStudentSchema)),
  options: await getPeopleOptions(),
});

export const actions: Actions = {
  default: async (event) => {
    const form = await superValidate(event, zod4(createStudentSchema));
    if (!form.valid) {
      return fail(400, { form });
    }
    const actorId = await actorIdFor(event.locals.session?.user.id);
    try {
      await createPerson({
        actorId,
        email: form.data.email,
        extensionName: form.data.extensionName,
        firstName: form.data.firstName,
        lastName: form.data.lastName,
        middleName: form.data.middleName,
        programCode: form.data.program,
        role: "student",
        sectionId: "",
        studentId: form.data.studentId,
        yearLevel: Number(form.data.yearLevel),
      });
    } catch (error_) {
      const text =
        error_ instanceof Error ? error_.message : "The account did not save.";
      return message(form, text, { status: 400 });
    }
    redirect(303, "/admin/students");
  },
};
