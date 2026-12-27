import { readRepresentativeInternSummaries } from "@catalyst-v2/core/ojt-records";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const { account, actor } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const result = await runServerEffect(
    readRepresentativeInternSummaries({ actor })
  );

  return {
    account,
    error: result.ok ? null : diagnose(result.error).message,
    rows: result.ok
      ? result.value.map((row) => ({
          actualMinutes: row.credit.actualMinutes,
          adviserName: row.adviserName,
          branchName: row.branchName,
          companyName: row.companyName,
          officialMinutes: row.credit.officialMinutes,
          officialStartDate: row.officialStartDate,
          pendingOvertimeMinutes: row.credit.pendingOvertimeMinutes,
          positionTitle: row.positionTitle,
          programName: row.programName,
          remainingMinutes: row.credit.remainingMinutes,
          slug: row.slug,
          status: row.status,
          studentName: row.studentName,
        }))
      : [],
  };
}) satisfies PageServerLoad;
