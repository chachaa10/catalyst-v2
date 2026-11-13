import {
  bulkReassignAdvisersSchema,
  listAdvisers,
  listSectionCourses,
  reassignAdvisers,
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

export const load = (async ({ request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);
  const search = url.searchParams.get("search") ?? "";

  const result = await runServerEffect(
    Effect.gen(function* loadSectionCoursesPage() {
      const { advisers, courses } = yield* Effect.all(
        {
          advisers: listAdvisers({ actor }),
          courses: listSectionCourses({ actor, search }),
        },
        { concurrency: "unbounded" }
      );
      return { advisers, courses };
    })
  );

  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }

  return { actor, ...result.value, search, user };
}) satisfies PageServerLoad;

export const actions = {
  bulkAssign: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const ids = form
      .getAll("ids")
      .filter((value): value is string => typeof value === "string");
    const parsed = bulkReassignAdvisersSchema.safeParse({
      adviserId: String(form.get("adviserId") ?? ""),
      ids,
      reason: String(form.get("reason") ?? ""),
    });
    if (!parsed.success) {
      return fail(400, {
        bulkResult: null,
        message: parsed.error.issues[0]?.message ?? "Check the form.",
      });
    }

    const result = await runServerEffect(
      reassignAdvisers({ ...parsed.data, actor })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        bulkResult: null,
        message: appErrorMessage(result.error),
      });
    }

    return { bulkResult: result.value };
  },
} satisfies Actions;
