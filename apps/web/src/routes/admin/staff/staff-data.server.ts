/** The request-scoped read for the staff list and its access exceptions. */
import { listStaffAccounts } from "@catalyst-v2/core/identity";
import type { Actor, StaffAccount } from "@catalyst-v2/core/identity";
import { error } from "@sveltejs/kit";

import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { readAdminSetup } from "#lib/server/admin/setup-facts.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";

import type { BlockedStaffView } from "../home-view.js";

export interface StaffData {
  blockedStaff: BlockedStaffView[];
  rows: StaffAccount[];
  setupLoaded: boolean;
}

/**
 * One read per request. `listStaffAccounts` checks the read permission in the
 * use case. The exceptions share the setup read with Admin Home but take no
 * term, because live work can sit outside the active term.
 */
export const readStaffData = async (actor: Actor): Promise<StaffData> => {
  const result = await runServerEffect(listStaffAccounts({ actor }));
  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
  const setup = await readAdminSetup({ actor, term: null });
  return {
    blockedStaff: setup.ok ? setup.value.blocked : [],
    rows: result.value,
    setupLoaded: setup.ok,
  };
};
