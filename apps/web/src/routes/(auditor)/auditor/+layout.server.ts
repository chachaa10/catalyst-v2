import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { takeAuditorFlash } from "#lib/server/flash.server.ts";

import type { LayoutServerLoad } from "./$types";

export const load = (async ({ locals, cookies }) => {
  const { account } = await loadRoleHome(locals.session, "auditor");

  return { account, flash: takeAuditorFlash(cookies) };
}) satisfies LayoutServerLoad;
