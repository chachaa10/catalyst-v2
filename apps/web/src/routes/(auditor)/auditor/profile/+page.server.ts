import {
  loadRoleProfile,
  roleProfileActions,
} from "#lib/features/users/account/role-profile-route.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals }) =>
  await loadRoleProfile(locals, "auditor")) satisfies PageServerLoad;

export const actions = roleProfileActions("auditor") satisfies Actions;
