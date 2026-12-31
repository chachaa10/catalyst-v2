import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { takeAdviserFlash } from "#lib/server/flash.server.ts";

import type { LayoutServerLoad } from "./$types";

export const load = (async ({ locals, cookies }) => {
  const { account } = await loadRoleHome(locals.session, "adviser");

  return { account, flash: takeAdviserFlash(cookies) };
}) satisfies LayoutServerLoad;
