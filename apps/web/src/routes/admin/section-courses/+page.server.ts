import {
  bulkReassignAdvisersSchema,
  listAdvisers,
  listSectionCourses,
  reassignAdvisers,
} from "@catalyst-v2/core/academics";
import { error, fail } from "@sveltejs/kit";
import { Effect } from "effect";
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const field = (form: FormData, name: string) => String(form.get(name) ?? "");
const entry = feedback.changeAdviser;

export const load = (async ({ request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);
  const search = url.searchParams.get("search") ?? "";

  const result = await runServerEffect(
    Effect.all(
      {
        advisers: listAdvisers({ actor }),
        courses: listSectionCourses({ actor, search }),
      },
      { concurrency: "unbounded" }
    )
  );
  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }

  return {
    actor,
    ...result.value,
    search,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
    user,
  };
}) satisfies PageServerLoad;

export const actions = {
  bulkAssign: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const values = {
      adviserId: field(form, "adviserId"),
      ids: form
        .getAll("ids")
        .filter((value): value is string => typeof value === "string"),
      reason: field(form, "reason"),
    };
    const parsed = bulkReassignAdvisersSchema.safeParse(values);
    if (!parsed.success) {
      const reason = parsed.error.issues[0]?.message ?? "Check the form.";
      return fail(400, {
        announce: null,
        error: fill(entry.failure, { reason }),
        errors: z.flattenError(parsed.error).fieldErrors,
        notice: null,
        outcome: null,
        values,
      });
    }

    // Every selected row already holds the adviser and no note is added. The
    // action reports an unchanged outcome and writes nothing.
    if (parsed.data.reason.trim() === "") {
      const current = await runServerEffect(
        listSectionCourses({ actor, search: "" })
      );
      if (current.ok) {
        const selected = new Set(parsed.data.ids);
        const unchanged = current.value
          .filter((row) => selected.has(row.id))
          .every((row) => row.adviserId === parsed.data.adviserId);
        if (unchanged && current.value.some((row) => selected.has(row.id))) {
          return {
            announce: "Adviser unchanged. No courses changed.",
            notice: "Adviser unchanged. No courses changed.",
            outcome: { status: "unchanged" as const },
          };
        }
      }
    }

    const result = await runServerEffect(
      reassignAdvisers({ ...parsed.data, actor })
    );
    if (!result.ok) {
      const reason = appErrorMessage(result.error);
      return fail(appErrorStatus(result.error), {
        announce: null,
        error: fill(entry.failure, { reason }),
        notice: null,
        outcome: null,
        values,
      });
    }

    const advisers = await runServerEffect(listAdvisers({ actor }));
    const adviserName = advisers.ok
      ? (advisers.value.find((row) => row.id === parsed.data.adviserId)?.name ??
        parsed.data.adviserId)
      : parsed.data.adviserId;
    const notice = fill(entry.success, { name: adviserName });
    return {
      announce: entry.announce,
      notice,
      outcome: {
        adviserId: parsed.data.adviserId,
        adviserName,
        failed: result.value.failed,
        status: "changed" as const,
        succeeded: result.value.succeeded,
      },
    };
  },
} satisfies Actions;
