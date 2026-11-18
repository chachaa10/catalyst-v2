import {
  deactivateAccount,
  listStaffAccounts,
  reactivateAccount,
} from "@catalyst-v2/core/identity";
import { error, fail } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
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
  return {
    canDeactivate: can("account", "deactivate"),
    canInvite: can("invitation", "create"),
    canReactivate: can("account", "update"),
    rows: result.value,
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
      return fail(appErrorStatus(result.error), {
        action: "deactivate" as const,
        message: appErrorMessage(result.error),
        ok: false,
      });
    }
    return {
      action: "deactivate" as const,
      message: "Account deactivated.",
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
        message: appErrorMessage(result.error),
        ok: false,
      });
    }
    return {
      action: "reactivate" as const,
      message: "Account reactivated.",
      ok: true,
    };
  },
};
