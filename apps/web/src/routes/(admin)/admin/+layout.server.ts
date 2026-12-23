import { getActiveTerm } from "@catalyst-v2/core/academics";
import { readNoticeCounts } from "@catalyst-v2/core/notifications";
import { runScheduledTransitions } from "@core/modules/academics/application/term-scheduler";
import { withCohortSettingsRepository } from "@core/modules/academics/persistence/prisma-cohort-settings-repository";

import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { takeFlash } from "#lib/server/flash.server.ts";

import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({ cookies, request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  await runServerEffect(
    withCohortSettingsRepository(runScheduledTransitions({ actor }))
  );

  const [termResult, countsResult] = await Promise.all([
    runServerEffect(getActiveTerm({ actor })),
    runServerEffect(readNoticeCounts({ actor })),
  ]);

  const term =
    termResult.ok && termResult.value !== null
      ? { name: termResult.value.name, state: termResult.value.state }
      : null;

  return {
    actor,
    failedNotices: countsResult.ok ? countsResult.value.failed : 0,
    flash: takeFlash(cookies),
    term,
    unreadNotices: countsResult.ok ? countsResult.value.unread : 0,
    user: { email: user.email, name: user.name },
  };
};
