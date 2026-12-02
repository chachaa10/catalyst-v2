import { error, fail, redirect } from "@sveltejs/kit";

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

import { draftErrors, draftFromForm } from "../draft-action.js";
import type { Actions, PageServerLoad } from "./$types";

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

  const latest = weeks.ok
    ? weeks.value.toSorted((left, right) =>
        right.weekStart.localeCompare(left.weekStart)
      )[0]
    : undefined;

  const thisWeek = mondayOf(todayIso());
  const weekStart = latest ? nextMonday(latest.weekStart) : thisWeek;
  const weekEnd = weekDays(weekStart)[6]?.date ?? weekStart;
  const weekNumber = latest === undefined ? 1 : latest.weekNumber + 1;

  return {
    form: {
      department: placement.ok ? (placement.value?.department ?? "") : "",
      days: emptyDays(weekStart),
      reportId: "",
      supervisorContact: "",
      supervisorName: placement.ok
        ? (placement.value?.supervisorName ?? "")
        : "",
      weekEnd,
      weekNumber,
      weekStart,
    },
    journal: journal.ok ? journal.value : [],
    journalFailure: journal.ok ? null : journal.failure,
    placement: placement.ok ? placement.value : null,
    placementFailure: placement.ok ? null : placement.failure,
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
    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        error: result.failure.message,
        values,
      });
    }

    redirect(303, `/student/war/${result.value.reportId}`);
  },
} satisfies Actions;
