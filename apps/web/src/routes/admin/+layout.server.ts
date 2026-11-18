import { getActorGrants } from "@catalyst-v2/core/identity";

import { runServerEffect } from "../../lib/server/effect-result.server";
import { guardRole } from "../../lib/server/role-guard";
import type { LayoutServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const data = await parent();
  const { actor, user } = guardRole(data, "admin");
  const result = await runServerEffect(getActorGrants({ actor }));
  const grants = result.ok
    ? result.value
        .filter((grant) => grant.allowed)
        .map((grant) => `${grant.resource}:${grant.action}`)
    : [];

  // The bell count comes from the notifications module. The home page owns the
  // retry. A missing count reads as zero.
  const failedNotices = 0;

  return { actor, failedNotices, grants, user };
}) satisfies LayoutServerLoad;
