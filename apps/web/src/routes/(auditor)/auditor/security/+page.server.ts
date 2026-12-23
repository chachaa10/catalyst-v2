import type { ServerLoad } from "@sveltejs/kit";

import {
  loadRoleSecurity,
  roleSecurityActions,
} from "#lib/server/security/role-security.server.ts";

export const load: ServerLoad = async ({ locals }) =>
  await loadRoleSecurity(locals, "auditor");

export const actions = roleSecurityActions("auditor");
