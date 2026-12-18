import {
  inviteStaff,
  inviteStaffSchema,
  staffRoles,
} from "@catalyst-v2/core/identity";
import { fail } from "@sveltejs/kit";
import { Schema } from "effect";

import { formatStatus } from "#lib/admin/format.ts";
import { failWith, textOf } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const roleItems = staffRoles.map((role) => ({
  label: formatStatus(role),
  value: role,
}));

export const load = (async ({ parent }) => {
  await parent();

  return { roles: roleItems };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const role = staffRoles.find((value) => value === textOf(formData, "role"));

    if (role === undefined) {
      return fail(400, {
        error: "Choose an adviser, company manager, or admin role.",
      });
    }

    const decoded = await runServerEffect(
      Schema.decodeEffect(inviteStaffSchema, { errors: "all" })({
        email: textOf(formData, "email"),
        name: textOf(formData, "name"),
        role,
      })
    );

    if (!decoded.ok) {
      return fail(400, { error: appErrorMessage(decoded.error) });
    }

    const result = await runServerEffect(
      inviteStaff({
        actor,
        email: decoded.value.email,
        name: decoded.value.name,
        role: decoded.value.role,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    return {
      error: undefined,
      invitation: {
        email: result.value.email,
        expiresAt: result.value.expiresAt.toISOString(),
        name: result.value.name,
        role: result.value.role,
        token: result.value.token,
      },
    };
  },
} satisfies Actions;
