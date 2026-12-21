import { listReviewRequests } from "@catalyst-v2/core/verification";

import {
  loadRoleHome,
  summaryOf,
} from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const { account, actor } = await loadRoleHome(
    locals.session,
    "company_manager"
  );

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

  return { account, summary };
}) satisfies PageServerLoad;
