import { fail } from "@sveltejs/kit";
import type { RequestEvent } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { saveDisplayNameFromForm } from "#lib/features/users/account/settings.server.ts";

export type ProfileRouteRole = "adviser" | "auditor" | "company_representative";

export const loadRoleProfile = async (
  locals: App.Locals,
  role: ProfileRouteRole
) => {
  const { account } = await loadRoleHome(locals.session, role);

  return { account };
};

export const roleProfileActions = (role: ProfileRouteRole) => ({
  default: async ({ locals, request }: RequestEvent) => {
    await loadRoleHome(locals.session, role);

    const outcome = await saveDisplayNameFromForm({
      formData: await request.formData(),
      headers: request.headers,
    });

    if (!outcome.ok) {
      return fail(outcome.status, {
        error: outcome.error,
        fieldErrors: outcome.fieldErrors,
      });
    }

    return { saved: outcome.value };
  },
});
