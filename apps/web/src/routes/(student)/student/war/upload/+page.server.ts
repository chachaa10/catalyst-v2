import { error, fail, redirect } from "@sveltejs/kit";

import { signedWarSchema } from "#lib/ojt/war-schema.js";
import { mondayOf, todayIso, weekDays } from "#lib/ojt/week.js";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnPlacement,
  listOwnWarWeeks,
  ojtFailureStatus,
  submitSignedWar,
} from "#lib/server/ojt/gateway.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";

import type { Actions, PageServerLoad } from "./$types";
import type { UploadFailure } from "./upload-action.js";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [placement, weeks] = await Promise.all([
    getOwnPlacement({ actor }),
    listOwnWarWeeks({ actor }),
  ]);

  const weekStart = mondayOf(todayIso());

  return {
    form: {
      reportId: "",
      weekEnd: weekDays(weekStart)[6]?.date ?? weekStart,
      weekNumber: 1,
      weekStart,
    },
    placement: placement.ok ? placement.value : null,
    placementFailure: placement.ok ? null : placement.failure,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
    weeks: weeks.ok ? weeks.value : [],
  };
}) satisfies PageServerLoad;

export const actions = {
  submit: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();
    if (body.get("assignment") !== actor.assignmentId) {
      error(403, "The active role changed. Reopen the upload.");
    }

    const fields = {
      reportId: String(body.get("reportId") ?? ""),
      weekEnd: String(body.get("weekEnd") ?? ""),
      weekNumber: String(body.get("weekNumber") ?? ""),
      weekStart: String(body.get("weekStart") ?? ""),
    };
    const parsed = signedWarSchema.safeParse(fields);

    if (!parsed.success) {
      return fail(400, {
        error: "Check the week fields and try again.",
        errors: parsed.error.flatten().fieldErrors,
        values: fields,
      } satisfies UploadFailure);
    }

    const upload = await readPdfFrom(body, "file");
    if (!upload.ok) {
      return fail(400, {
        error: upload.message,
        errors: {},
        values: fields,
      } satisfies UploadFailure);
    }

    // A retry of the same signed week opens the week on record. It writes no
    // new file and adds no hours.
    const weeks = await listOwnWarWeeks({ actor });
    const existing = weeks.ok
      ? weeks.value.find(
          (week) =>
            week.weekStart === parsed.data.weekStart &&
            week.status === "in_review"
        )
      : undefined;
    if (existing) {
      redirect(303, `/student/war/${existing.id}`);
    }

    const result = await submitSignedWar({
      actor,
      file: upload.file,
      reportId: null,
      weekEnd: parsed.data.weekEnd,
      weekNumber: parsed.data.weekNumber,
      weekStart: parsed.data.weekStart,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        error: result.failure.message,
        errors: {},
        values: fields,
      } satisfies UploadFailure);
    }

    redirect(303, `/student/war/${result.value.reportId}`);
  },
} satisfies Actions;
