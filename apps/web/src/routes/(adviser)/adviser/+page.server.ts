import { readAdviserQueue } from "@catalyst-v2/core/placements";

import {
  loadRoleHome,
  summaryOf,
} from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const { account, actor } = await loadRoleHome(locals.session, "adviser");

  const result = await runServerEffect(readAdviserQueue({ actor }));

  const summary = summaryOf(
    result.ok
      ? {
          ok: true as const,
          value: {
            counts: result.value.counts,
            narratives: result.value.narratives.slice(0, 5).map((row) => ({
              companyName: row.companyName,
              studentName: row.studentName,
              submittedAt: row.submittedAt,
            })),
            war: result.value.war.slice(0, 5).map((row) => ({
              studentName: row.studentName,
              weekNumber: row.weekNumber,
              weekStart: row.weekStart,
            })),
          },
        }
      : result,
    (queue) => queue.counts.war === 0 && queue.counts.narratives === 0
  );

  return { account, summary };
}) satisfies PageServerLoad;
