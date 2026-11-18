import {
  bulkReassignAdvisersSchema,
  listAdvisers,
  listSectionCourses,
  reassignAdvisers,
} from "@catalyst-v2/core/academics";
import { error, fail } from "@sveltejs/kit";
import { Effect } from "effect";

import { feedback, fill } from "../../../lib/feedback/register.js";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runServerEffect } from "../../../lib/server/effect-result.server";
import type { Actions, PageServerLoad } from "./$types";

/**
 * The register holds no bulk row. The adviser row of the section course form is
 * the closest row, so the list reports the same text.
 */
const entry = feedback.changeAdviser;

const assignFailed = (status: number, reason: string) => {
  const text = fill(entry.failure, { reason });
  return fail(status, {
    announce: text,
    bulkResult: null,
    message: text,
    notice: null,
  });
};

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
      return assignFailed(
        400,
        parsed.error.issues[0]?.message ?? "Check the form."
      );
    }

    const result = await runServerEffect(
      reassignAdvisers({ ...parsed.data, actor })
    );

    if (!result.ok) {
      return assignFailed(
        appErrorStatus(result.error),
        appErrorMessage(result.error)
      );
    }

    const advisers = await runServerEffect(listAdvisers({ actor }));
    const adviserName = advisers.ok
      ? (advisers.value.find((row) => row.id === parsed.data.adviserId)?.name ??
        parsed.data.adviserId)
      : parsed.data.adviserId;

    return {
      announce: entry.announce,
      bulkResult: result.value,
      message: null,
      notice: fill(entry.success, { name: adviserName }),
    };
  },
} satisfies Actions;
