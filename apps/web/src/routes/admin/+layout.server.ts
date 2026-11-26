import { guardRole } from "../../lib/server/role-guard";
import type { LayoutServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const data = await parent();
  const { actor, user } = guardRole(data, "admin");

  // The actor load reads the grant set for the role. The screen hides a
  // control with it. The server still checks each action.
  const failedNotices = 0;

  return { actor, failedNotices, grants: actor.grants ?? [], user };
}) satisfies LayoutServerLoad;
