import { fail, redirect } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import {
  actorIdFor,
  createPerson,
  getPeopleOptions,
} from "#lib/server/people.server.ts";

import { createAdviserSchema } from "./schema.js";

export const load: ServerLoad = async () => ({
  form: await superValidate(zod4(createAdviserSchema)),
  options: await getPeopleOptions(),
});

export const actions: Actions = {
  default: async (event) => {
    const form = await superValidate(event.request, zod4(createAdviserSchema));
    if (!form.valid) {
      return fail(400, { form });
    }
    const actorId = await actorIdFor(event.locals.session?.user.id);
    try {
      await createPerson({
        actorId,
        email: form.data.email,
        extensionName: "",
        firstName: form.data.firstName,
        lastName: form.data.lastName,
        middleName: form.data.middleName,
        programCode: "",
        role: "adviser",
        sectionId: form.data.section,
        studentId: "",
        yearLevel: 0,
      });
    } catch (error_) {
      return message(
        form,
        error_ instanceof Error ? error_.message : "The account did not save.",
        { status: 400 }
      );
    }
    redirect(303, "/admin/advisers");
  },
};
