import { fail, redirect } from "@sveltejs/kit";
import type { Actions } from "@sveltejs/kit";

import { actorIdFor, createPerson } from "#lib/server/people.server.ts";

const text = (data: FormData, name: string) =>
  String(data.get(name) ?? "").trim();

export const actions: Actions = {
  default: async (event) => {
    const data = await event.request.formData();
    const actorId = await actorIdFor(event.locals.session?.user.id);
    try {
      await createPerson({
        actorId,
        email: text(data, "email"),
        extensionName: text(data, "extensionName"),
        firstName: text(data, "firstName"),
        lastName: text(data, "lastName"),
        middleName: text(data, "middleName"),
        password: String(data.get("password") ?? ""),
        programCode: "",
        role: "auditor",
        sectionId: "",
        studentId: "",
        yearLevel: 0,
      });
    } catch (error_) {
      return fail(400, {
        message:
          error_ instanceof Error
            ? error_.message
            : "The account did not save.",
      });
    }
    redirect(303, "/admin/auditors");
  },
};
