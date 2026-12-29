import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { downloadPef } from "#lib/server/ojt/pef.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  const { actor } = await loadRoleHome(locals.session, "adviser");

  return await downloadPef(actor, params.placement, params.scan);
};
