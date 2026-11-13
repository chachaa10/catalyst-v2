import {
  listPrograms,
  setProgramOjtStart,
  setProgramOjtStartSchema,
} from "@catalyst-v2/core/academics";
import { error, fail } from "@sveltejs/kit";
import { Effect } from "effect";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runServerEffect } from "../../../lib/server/effect-result.server";
import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  const result = await runServerEffect(listPrograms({ actor }));
  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }
  return { actor, programs: result.value, user };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const ids = form.getAll("id").map((value) => String(value).trim());
    if (ids.length === 0) {
      return fail(400, { message: "Select a program." });
    }

    const updates: { id: string; ojtStartYear: number }[] = [];
    for (const id of ids) {
      const ojtStartYear =
        String(form.get(`ojtStartYear_${id}`) ?? "").trim() || "3";
      const parsed = setProgramOjtStartSchema.safeParse({ ojtStartYear });
      if (!parsed.success) {
        return fail(400, {
          message:
            parsed.error.issues[0]?.message ?? "Select 3rd year or 4th year.",
        });
      }
      updates.push({ id, ojtStartYear: parsed.data.ojtStartYear });
    }

    const result = await runServerEffect(
      Effect.all(
        updates.map((update) => setProgramOjtStart({ actor, ...update })),
        { concurrency: "unbounded" }
      )
    );
    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        message: appErrorMessage(result.error),
      });
    }
    return { saved: true };
  },
} satisfies Actions;
