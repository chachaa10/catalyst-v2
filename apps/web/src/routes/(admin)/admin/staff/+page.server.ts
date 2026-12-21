import {
  deactivateAccount,
  reactivateAccount,
} from "@catalyst-v2/core/identity";
import { deactivateAccountSchema } from "@catalyst-v2/core/identity/contract";
import { fail } from "@sveltejs/kit";
import { Schema } from "effect";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { loadCan } from "#lib/server/permission.ts";
import { requestAdminActor } from "@/routes/admin/home.server.js";

import type { Actions, PageServerLoad } from "./$types";
import { reactivateAccountSchema } from "./schema.js";
import { readStaffData } from "./staff-data.server.js";

export const load = (async ({ parent }) => {
  const layout = await parent();
  const { actor } = layout;
  const data = await readStaffData(actor);
  const can = loadCan(actor);

  return {
    ...data,
    canDeactivate: can("account", "deactivate"),
    canInvite: can("invitation", "create"),
    canReactivate: can("account", "update"),
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;

const isText = (value: FormDataEntryValue | null): value is string =>
  Schema.is(Schema.String)(value);

const fieldText = (form: FormData, name: string) => {
  const value = form.get(name);

  return isText(value) ? value : "";
};

export const actions: Actions = {
  deactivate: async ({ locals, request }) => {
    const actor = await requestAdminActor(locals);
    const form = await request.formData();

    const checked = deactivateAccountSchema.safeParse({
      reason: fieldText(form, "reason"),
      userId: fieldText(form, "userId"),
    });

    if (!checked.success) {
      return fail(400, {
        action: "deactivate" as const,
        announce: "",
        error: "Check the reason.",
        errors: z.flattenError(checked.error).fieldErrors,
        message: feedback.deactivateAccount.failure,
        ok: false,
      });
    }

    const result = await runServerEffect(
      deactivateAccount({
        actor,
        reason: checked.data.reason,
        userId: checked.data.userId,
      })
    );

    if (!result.ok) {
      const text = fill(feedback.deactivateAccount.failure, {
        reason: appErrorMessage(result.error),
      });

      return fail(appErrorStatus(result.error), {
        action: "deactivate" as const,
        announce: text,
        error: text,
        message: text,
        ok: false,
      });
    }

    return {
      action: "deactivate" as const,
      announce: feedback.deactivateAccount.announce,
      message: feedback.deactivateAccount.success,
      ok: true,
      outcome: {
        state: "deactivated" as const,
        status: "changed" as const,
        userId: checked.data.userId,
      },
    };
  },
  reactivate: async ({ locals, request }) => {
    const actor = await requestAdminActor(locals);
    const form = await request.formData();

    const checked = reactivateAccountSchema.safeParse({
      userId: fieldText(form, "userId"),
    });

    if (!checked.success) {
      return fail(400, {
        action: "reactivate" as const,
        announce: "",
        error: "Choose an account.",
        message: "Choose an account.",
        ok: false,
      });
    }

    const result = await runServerEffect(
      reactivateAccount({ actor, userId: checked.data.userId })
    );

    if (!result.ok) {
      const text = appErrorMessage(result.error);

      return fail(appErrorStatus(result.error), {
        action: "reactivate" as const,
        announce: text,
        error: text,
        message: text,
        ok: false,
      });
    }

    return {
      action: "reactivate" as const,
      announce: "Account reactivated.",
      message: "Account reactivated.",
      ok: true,
      outcome: {
        state: "active" as const,
        status: "changed" as const,
        userId: checked.data.userId,
      },
    };
  },
};
