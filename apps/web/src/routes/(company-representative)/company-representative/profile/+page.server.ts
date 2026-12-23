import {
  loadRoleProfile,
  roleProfileActions,
} from "#lib/features/account/role-profile-route.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals }) =>
  await loadRoleProfile(
    locals,
    "company_representative"
  )) satisfies PageServerLoad;

export const actions = roleProfileActions(
  "company_representative"
) satisfies Actions;
