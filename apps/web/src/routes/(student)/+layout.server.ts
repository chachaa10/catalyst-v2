import { readNoticeCounts } from "@catalyst-v2/core/notifications";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { takeStudentFlash } from "#lib/server/flash.server.ts";

import type { LayoutServerLoad } from "./$types";

export const load = (async ({ cookies, locals }) => {
  const { account, actor } = await loadRoleHome(locals.session, "student");

  const counts = await runServerEffect(readNoticeCounts({ actor }));

  return {
    account,
    actor,
    flash: takeStudentFlash(cookies),
    unreadNotices: counts.ok ? counts.value.unread : 0,
  };
}) satisfies LayoutServerLoad;
