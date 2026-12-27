import { readAdviserWorkSummaries } from "@catalyst-v2/core/ojt-records";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const { account, actor } = await loadRoleHome(locals.session, "adviser");
  const result = await runServerEffect(readAdviserWorkSummaries({ actor }));

  return {
    account,
    error: result.ok ? null : diagnose(result.error).message,
    rows: result.ok
      ? result.value.map((row) => ({
          actualMinutes: row.credit.actualMinutes,
          adviserName: row.placement.adviserName,
          companyName: row.placement.companyName,
          officialMinutes: row.credit.officialMinutes,
          officialStartDate: row.placement.officialStartDate,
          pendingOvertimeMinutes: row.credit.pendingOvertimeMinutes,
          progressPercent: row.credit.progressPercent,
          remainingMinutes: row.credit.remainingMinutes,
          slug: row.placement.slug,
          status: row.placement.status,
          studentName: row.placement.studentName,
          targetMinutes: row.placement.requiredHoursSnapshot * 60,
        }))
      : [],
  };
}) satisfies PageServerLoad;
