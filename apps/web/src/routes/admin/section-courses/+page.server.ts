import {
  bulkReassignAdvisersSchema,
  getSection,
  listAdvisers,
  listSections,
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
    Effect.gen(function* loadSectionCourses() {
      const { advisers, sections } = yield* Effect.all(
        {
          advisers: listAdvisers({ actor }),
          sections: listSections({
            actor,
            programCode: "",
            search,
            termCode: "",
          }),
        },
        { concurrency: "unbounded" }
      );
      const details = yield* Effect.forEach(
        sections,
        (section) => getSection({ actor, id: section.id }),
        { concurrency: "unbounded" }
      );
      return { advisers, details };
    })
  );

  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }

  const { advisers, details } = result.value;
  const courses = details.flatMap((detail) =>
    detail === null
      ? []
      : detail.courses.map((course) => ({
          ...course,
          programCode: detail.programCode,
          termCode: detail.termCode,
        }))
  );

  return { actor, advisers, courses, search, user };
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
