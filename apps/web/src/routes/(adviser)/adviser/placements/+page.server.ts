import {
  listSharedMoaCoverages,
  readAdviserWorkSummaries,
} from "@catalyst-v2/core/ojt-records";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const { account, actor } = await loadRoleHome(locals.session, "adviser");

  const [result, sharedResult] = await Promise.all([
    runServerEffect(readAdviserWorkSummaries({ actor })),
    runServerEffect(listSharedMoaCoverages({ actor })),
  ]);

  let error: string | null = null;

  if (!result.ok) {
    error = diagnose(result.error).message;
  } else if (!sharedResult.ok) {
    error = diagnose(sharedResult.error).message;
  }

  return {
    account,
    error,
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
    sharedCoverages: sharedResult.ok
      ? sharedResult.value.map((row) => ({
          agreementReference: row.agreementReference,
          companyName: row.companyName,
          coveredFrom: row.coveredFrom,
          coveredUntil: row.coveredUntil,
          coveredWorkplace: row.coveredWorkplace,
          notes: row.notes,
          notarized: row.notarized,
          status: row.status,
          verifiedAt: row.verifiedAt,
          verifiedByName: row.verifiedByName,
        }))
      : [],
  };
}) satisfies PageServerLoad;
