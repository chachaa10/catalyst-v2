import {
  loadRoleProfile,
  roleProfileActions,
} from "#lib/features/users/account/role-profile-route.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals }) =>
  await loadRoleProfile(locals, "adviser")) satisfies PageServerLoad;

export const actions = roleProfileActions("adviser") satisfies Actions;
