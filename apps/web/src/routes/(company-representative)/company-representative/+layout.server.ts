import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { takePostingFlash } from "#lib/server/flash.server.ts";

import type { LayoutServerLoad } from "./$types";

export const load = (async ({ cookies, locals }) => {
  const { account } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  return { account, flash: takePostingFlash(cookies) };
}) satisfies LayoutServerLoad;
