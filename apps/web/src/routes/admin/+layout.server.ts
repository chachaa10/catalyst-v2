import { guardRole } from "@/lib/server/role-guard";

import type { LayoutServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const data = await parent();
  const { actor, user } = guardRole(data, "admin");

  const failedNotices = 0;

  return { actor, failedNotices, grants: actor.grants ?? [], user };
}) satisfies LayoutServerLoad;
