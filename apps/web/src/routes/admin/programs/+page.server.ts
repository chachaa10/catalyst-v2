import {
  listPrograms,
  setProgramOjtStart,
  setProgramOjtStartSchema,
} from "@catalyst-v2/core/academics";
import { error, fail } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runtime } from "../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  try {
    const programs = await runtime.runPromise(listPrograms({ actor }));
    return { actor, programs, user };
  } catch (error_) {
    error(500, appErrorMessage(error_));
  }
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const id = String(form.get("id") ?? "").trim();
    const ojtStartYear = String(form.get("ojtStartYear") ?? "").trim() || "3";
    const parsed = setProgramOjtStartSchema.safeParse({ ojtStartYear });
    if (!parsed.success || id.length === 0) {
      return fail(400, {
        message:
          parsed.success === false
            ? (parsed.error.issues[0]?.message ??
              "Select 3rd year or 4th year.")
            : "Select a program.",
      });
    }

    try {
      await runtime.runPromise(
        setProgramOjtStart({
          actor,
          id,
          ojtStartYear: parsed.data.ojtStartYear,
        })
      );
      return { saved: true };
    } catch (error_) {
      return fail(appErrorStatus(error_), {
        message: appErrorMessage(error_),
      });
    }
  },
} satisfies Actions;
