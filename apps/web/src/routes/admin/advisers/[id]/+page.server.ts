import { error, fail } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import {
  actorIdFor,
  getAdviser,
  setPersonActive,
  updatePerson,
} from "#lib/server/people.server.ts";

import { updateAdviserSchema } from "./schema.js";

export const load: ServerLoad = async (event) => {
  const adviser = await getAdviser(event.params.id ?? "");
  if (!adviser) {
    throw error(404, "Adviser not found");
  }
  return {
    adviser,
    updateForm: await superValidate(
      {
        email: adviser.email ?? "",
        extensionName: "",
        firstName: adviser.fullName ?? "",
        lastName: "",
        middleName: "",
      },
      zod4(updateAdviserSchema)
    ),
  };
};

export const actions: Actions = {
  deactivate: async (event) => {
    const actorId = await actorIdFor(event.locals.session?.user.id);
    try {
      await setPersonActive({
        activate: false,
        actorId,
        id: event.params.id ?? "",
        role: "adviser",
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
    const actorId = await actorIdFor(event.locals.session?.user.id);
    try {
      await setPersonActive({
        activate: true,
        actorId,
        id: event.params.id ?? "",
        role: "adviser",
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
    const updateForm = await superValidate(
      event.request,
      zod4(updateAdviserSchema)
    );
    if (!updateForm.valid) {
      return fail(400, { updateForm });
    }
    const actorId = await actorIdFor(event.locals.session?.user.id);
    try {
      await updatePerson({
        actorId,
        email: updateForm.data.email,
        extensionName: updateForm.data.extensionName,
        firstName: updateForm.data.firstName,
        id: event.params.id ?? "",
        lastName: updateForm.data.lastName,
        middleName: updateForm.data.middleName,
        programCode: "",
        role: "adviser",
        yearLevel: 0,
      });
      return { success: true };
    } catch (error_) {
      return message(
        updateForm,
        error_ instanceof Error ? error_.message : "The record did not save.",
        { status: 400 }
      );
    }
  },
};
