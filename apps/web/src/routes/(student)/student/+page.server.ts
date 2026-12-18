import { readStudentPlacement } from "@catalyst-v2/core/placements";

import {
  loadRoleHome,
  summaryOf,
} from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const { account, actor } = await loadRoleHome(locals.session, "student");

  const result = await runServerEffect(readStudentPlacement({ actor }));

  const summary = summaryOf(
    result.ok
      ? {
          ok: true as const,
          value: {
            adviserName: result.value.adviserName,
            companyName: result.value.companyName,
            hours: result.value.hours,
            narrativeStatus: result.value.narrativeStatus,
            pefBlockedReason: result.value.pefBlockedReason,
            programCode: result.value.programCode,
            sectionCourseCode: result.value.sectionCourseCode,
            startedAt: result.value.startedAt,
            status: result.value.status,
            supervisorName: result.value.supervisorName,
          },
        }
      : result
  );

  return { account, summary };
}) satisfies PageServerLoad;
