import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";

import type { LayoutServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const { account } = await loadRoleHome(locals.session, "auditor");

  return { account };
}) satisfies LayoutServerLoad;
