import { listStaffAccounts } from "@catalyst-v2/core/identity";
import type { Actor, StaffAccount } from "@catalyst-v2/core/identity";
import { error } from "@sveltejs/kit";

import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { readAdminSetup } from "#lib/server/admin/setup-facts.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import type { BlockedStaffView } from "@/routes/admin/home-view.js";

export interface StaffData {
  blockedStaff: BlockedStaffView[];
  rows: StaffAccount[];
  setupLoaded: boolean;
}

const valueOf = <T>(result: { ok: boolean; value?: T }) =>
  result.ok && "value" in result ? result.value : undefined;

export const readStaffData = async (actor: Actor) => {
  const result = await runServerEffect(listStaffAccounts({ actor }));

  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }

  const setup = await readAdminSetup({ actor, term: null });

  const setupValue = valueOf(setup);

  return {
    blockedStaff: setupValue?.blocked ?? [],
    rows: result.value,
    setupLoaded: setup.ok,
  };
};
