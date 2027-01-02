import { staffBroadcasts } from "@catalyst-v2/core/placements";
import { listReviewRequests } from "@catalyst-v2/core/verification";

import {
  loadRoleHome,
  summaryOf,
} from "#lib/features/role-home/role-home.server.ts";
import { changeBroadcastEmail } from "#lib/server/broadcasts.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const { account, actor } = await loadRoleHome(locals.session, "auditor");

  const deferred = (async () => {
    const result = await runServerEffect(
      listReviewRequests({ actor, openOnly: true })
    );

    const summary = summaryOf(
      result.ok
        ? {
            ok: true as const,
            value: result.value.map((row) => ({
              companyName: row.companyName,
              conflicted: row.conflicted,
              createdAt: row.createdAt,
              kind: row.kind,
              latestStatus: row.latestStatus,
              submittedAt: row.submittedAt,
            })),
          }
        : result,
      (rows) => rows.length === 0
    );

    const notices = await runServerEffect(staffBroadcasts(actor));

    return { notices: notices.ok ? notices.value : null, summary };
  })();

  return { account, deferred };
}) satisfies PageServerLoad;

export const actions = {
  email: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");

    return await changeBroadcastEmail(actor, request);
  },
} satisfies Actions;
