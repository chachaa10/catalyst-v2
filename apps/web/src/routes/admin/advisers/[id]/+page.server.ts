import { error, fail } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";

import {
  actorIdFor,
  getAdviser,
  setPersonActive,
  updatePerson,
} from "#lib/server/people.server.ts";

const text = (data: FormData, name: string) =>
  String(data.get(name) ?? "").trim();

export const load: ServerLoad = async (event) => {
  const adviser = await getAdviser(event.params.id ?? "");
  if (!adviser) {
    throw error(404, "Adviser not found");
  }
  return { adviser };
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
        programCode: "",
        role: "adviser",
        yearLevel: 0,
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
