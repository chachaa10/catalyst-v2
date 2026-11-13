import { error, fail } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import {
  actorIdFor,
  getAuditor,
  setPersonActive,
  updatePerson,
} from "#lib/server/people.server.ts";

import { updateAuditorSchema } from "./schema.js";

export const load: ServerLoad = async (event) => {
  const auditor = await getAuditor(event.params.id ?? "");
  if (!auditor) {
    throw error(404, "Auditor not found");
  }
  return {
    auditor,
    updateForm: await superValidate(
      {
        email: auditor.email ?? "",
        extensionName: "",
        firstName: auditor.fullName ?? "",
        lastName: "",
        middleName: "",
      },
      zod4(updateAuditorSchema)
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
        role: "auditor",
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
        role: "auditor",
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
      zod4(updateAuditorSchema)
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
        role: "auditor",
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
