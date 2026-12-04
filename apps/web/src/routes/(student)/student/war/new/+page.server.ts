import { error, fail, redirect } from "@sveltejs/kit";
import { z } from "zod";

import { warDraftSchema } from "#lib/ojt/war-schema.js";
import { mondayOf, nextMonday, todayIso, weekDays } from "#lib/ojt/week.js";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnPlacement,
  listOwnJournal,
  listOwnWarWeeks,
  ojtFailureStatus,
} from "#lib/server/ojt/gateway.server.js";
import { persistWarDraft } from "#lib/server/ojt/war-draft.server.js";
import {
  draftErrors,
  draftFromForm,
} from "@/routes/(student)/student/war/draft-action.js";

import type { Actions, PageServerLoad } from "./$types";

const failureSchema = z.object({
  code: z.enum([
    "UNAVAILABLE",
    "VALIDATION",
    "UNAUTHORIZED",
    "FORBIDDEN",
    "NOT_FOUND",
    "CONFLICT",
    "DATABASE",
    "INTERNAL",
  ]),
  message: z.string(),
});

const internalFailure = {
  code: "INTERNAL",
  message: "The request failed. Try again.",
} as const;

const savedReportSchema = z.object({ reportId: z.string() });

const isSuccess = <T>(result: {
  ok: boolean;
  value?: T;
}): result is { ok: true; value: T } =>
  result.ok && "value" in result && result.value !== undefined;

const failureOf = (result: { ok: boolean; failure?: unknown }) => {
  if (result.ok) {
    return null;
  }

  const parsed = failureSchema.safeParse(result.failure);

  return parsed.success ? parsed.data : internalFailure;
};

const emptyDays = (weekStart: string) =>
  weekDays(weekStart).map(() => ({
    accomplishments: "",
    hours: 0,
    minutes: 0,
    timeRanges: [{ end: "", start: "" }],
  }));

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [placement, weeks, journal] = await Promise.all([
    getOwnPlacement({ actor }),
    listOwnWarWeeks({ actor }),
    listOwnJournal({ actor }),
  ]);

  const placementValue = isSuccess(placement) ? placement.value : null;
  const weeksValue = isSuccess(weeks) ? weeks.value : [];
  const journalValue = isSuccess(journal) ? journal.value : [];

  const [latest] = weeksValue.toSorted((left, right) =>
    right.weekStart.localeCompare(left.weekStart)
  );

  const thisWeek = mondayOf(todayIso());

  const weekStart =
    latest === undefined ? thisWeek : nextMonday(latest.weekStart);

  const weekEnd = weekDays(weekStart)[6]?.date ?? weekStart;
  const weekNumber = latest === undefined ? 1 : latest.weekNumber + 1;

  return {
    form: {
      department: placementValue?.department ?? "",
      days: emptyDays(weekStart),
      reportId: "",
      supervisorContact: "",
      supervisorName: placementValue?.supervisorName ?? "",
      weekEnd,
      weekNumber,
      weekStart,
    },
    journal: journalValue,
    journalFailure: isSuccess(journal) ? null : failureOf(journal),
    placement: placementValue,
    placementFailure: isSuccess(placement) ? null : failureOf(placement),
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  saveDraft: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();

    if (body.get("assignment") !== actor.assignmentId) {
      error(403, "The active role changed. Reopen the report.");
    }

    const values = draftFromForm(body);
    const parsed = warDraftSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        error: "Check the week before saving.",
        errors: draftErrors(parsed.error),
        values,
      });
    }

    const result = await persistWarDraft(actor, parsed.data);

    const failure = failureOf(result);

    if (failure !== null) {
      return fail(ojtFailureStatus(failure), {
        error: failure.message,
        values,
      });
    }

    const saved = isSuccess<unknown>(result)
      ? savedReportSchema.safeParse(result.value)
      : null;

    if (saved === null || !saved.success) {
      return fail(500, {
        error: "The report was not saved. Try again.",
        values,
      });
    }

    return redirect(303, `/student/war/${saved.data.reportId}`);
  },
} satisfies Actions;
