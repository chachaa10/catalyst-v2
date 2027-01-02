import {
  readAdminContactNumber,
  updateAdminContactNumber,
} from "@catalyst-v2/core/identity";
import { fail } from "@sveltejs/kit";

import { textOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor, user } = await parent();

  const deferred = (async () => {
    const contact = await runServerEffect(readAdminContactNumber({ actor }));

    return { contactNumber: contact.ok ? contact.value.phoneNumber : "" };
  })();

  return {
    account: { email: user.email, name: user.name, role: actor.role },
    deferred,
  };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    if (formData.has("name")) {
      return fail(403, {
        error:
          "Admin name changes require the school-authorized recovery or correction process.",
        fieldErrors: {},
      });
    }

    const phoneNumber = textOf(formData, "phoneNumber");

    const updated = await runServerEffect(
      updateAdminContactNumber({ actor, phoneNumber })
    );

    if (!updated.ok) {
      const detail = diagnose(updated.error);

      return fail(detail.status ?? 400, {
        error: detail.message,
        fieldErrors: detail.fieldErrors ?? {},
      });
    }

    const nextNumber = updated.value.phoneNumber || "not set";
    let message = "Contact number unchanged.";

    if (updated.value.changed) {
      message =
        updated.value.previous === ""
          ? `Contact number set to ${nextNumber}.`
          : `Contact number changed from ${updated.value.previous} to ${nextNumber}.`;
    }

    return {
      changed: updated.value.changed,
      error: undefined,
      fieldErrors: {},
      message,
      phoneNumber: updated.value.phoneNumber,
    };
  },
} satisfies Actions;
