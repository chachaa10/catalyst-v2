import { listOwnMemberships } from "@catalyst-v2/core/organizations";

import {
  loadRoleHome,
  summaryOf,
} from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const { account, actor } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const deferred = (async () => {
    const result = await runServerEffect(listOwnMemberships({ actor }));

    const summary = summaryOf(
      result.ok
        ? {
            ok: true as const,
            value: result.value.map((row) => ({
              companyName: row.companyName,
              reason: row.reason,
              requestedAt: row.requestedAt,
              status: row.status,
            })),
          }
        : result,
      (rows) => rows.length === 0
    );

    return { summary };
  })();

  return { account, deferred };
}) satisfies PageServerLoad;
