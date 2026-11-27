import {
  deactivateAccount,
  listStaffAccounts,
  reactivateAccount,
} from "@catalyst-v2/core/identity";
import { error, fail } from "@sveltejs/kit";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { readAdminSetup } from "#lib/server/admin/setup-facts.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { loadCan } from "#lib/server/permission.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ request }) => {
  const { actor } = await requireAdmin(request.headers);
  const result = await runServerEffect(listStaffAccounts({ actor }));
  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
  const can = await loadCan(actor);
  // The access exceptions name the staff member and the live work. The read
  // takes no term, because a placement or a review can wait outside a term.
  const setup = await readAdminSetup({ actor, term: null });
  return {
    blockedStaff: setup.ok ? setup.value.blocked : [],
    canDeactivate: can("account", "deactivate"),
    canInvite: can("invitation", "create"),
    canReactivate: can("account", "update"),
    rows: result.value,
    setupLoaded: setup.ok,
  };
};

export const actions: Actions = {
  deactivate: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const data = await request.formData();
    const result = await runServerEffect(
      deactivateAccount({
        actor,
        reason: String(data.get("reason") ?? ""),
        userId: String(data.get("userId") ?? ""),
      })
    );
    if (!result.ok) {
      const text = fill(feedback.deactivateAccount.failure, {
        reason: appErrorMessage(result.error),
      });
      return fail(appErrorStatus(result.error), {
        action: "deactivate" as const,
        announce: text,
        message: text,
        ok: false,
      });
    }
    return {
      action: "deactivate" as const,
      announce: feedback.deactivateAccount.announce,
      message: feedback.deactivateAccount.success,
      ok: true,
    };
  },
  reactivate: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const data = await request.formData();
    const result = await runServerEffect(
      reactivateAccount({ actor, userId: String(data.get("userId") ?? "") })
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        action: "reactivate" as const,
        announce: appErrorMessage(result.error),
        message: appErrorMessage(result.error),
        ok: false,
      });
    }
    return {
      action: "reactivate" as const,
      announce: "Account reactivated.",
      message: "Account reactivated.",
      ok: true,
    };
  },
};
