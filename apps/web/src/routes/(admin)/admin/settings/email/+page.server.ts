import {
  readEmailSettings,
  updateEmailSettings,
} from "@catalyst-v2/core/notifications";
import { fail } from "@sveltejs/kit";

import { textOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ request }) => {
  const { actor } = await requireAdmin(request.headers);

  const deferred = (async () => {
    const result = await runServerEffect(readEmailSettings(actor));

    return { limit: result.ok ? result.value.limit : 400 };
  })();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();
    const raw = textOf(formData, "dailyLimit");

    if (!/^\d+$/u.test(raw)) {
      const message =
        "Enter the daily bulk limit as a whole number from 1 to 100000.";

      return fail(400, {
        error: message,
        fieldErrors: { dailyLimit: message },
      });
    }

    const next = Number(raw);

    if (next < 1 || next > 100_000) {
      const message =
        "Enter the daily bulk limit as a whole number from 1 to 100000.";

      return fail(400, {
        error: message,
        fieldErrors: { dailyLimit: message },
      });
    }

    const saved = await runServerEffect(
      updateEmailSettings({ actor, dailyLimit: next })
    );

    if (!saved.ok) {
      const detail = diagnose(saved.error);

      return fail(detail.status ?? 500, {
        error: detail.message,
        fieldErrors: {},
      });
    }

    return {
      error: undefined,
      fieldErrors: {},
      limit: saved.value.limit,
      message: `Daily bulk limit changed from ${saved.value.previous} to ${saved.value.limit}.`,
    };
  },
} satisfies Actions;
