import { fail, redirect } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";
import { Effect } from "effect";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { setFlash } from "#lib/server/flash.server.ts";
import {
  actorIdFor,
  createPerson,
  getPeopleOptions,
} from "#lib/server/people.server.ts";

import { runServerEffect } from "../../../../lib/server/effect-result.server";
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
    const result = await runServerEffect(
      Effect.tryPromise({
        catch: (error_) => error_,
        try: () =>
          createPerson({
            actorId,
            email: form.data.email,
            extensionName: "",
            firstName: form.data.firstName,
            lastName: form.data.lastName,
            middleName: form.data.middleName,
            programCode: "",
            role: "adviser",
            sectionCourseIds: form.data.sectionCourseIds,
            sectionId: form.data.section,
            studentId: "",
            yearLevel: 0,
          }),
      })
    );
    if (!result.ok) {
      return message(
        form,
        result.error instanceof Error
          ? result.error.message
          : "The account did not save.",
        { status: 400 }
      );
    }
    setFlash(event.cookies);
    redirect(303, "/admin/advisers");
  },
};
