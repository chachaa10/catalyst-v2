import { fail, redirect } from "@sveltejs/kit";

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
    weeks: weeks.ok ? weeks.value : [],
  };
}) satisfies PageServerLoad;

export const actions = {
  submit: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();

    const parsed = signedWarSchema.safeParse({
      reportId: body.get("reportId") ?? "",
      weekEnd: body.get("weekEnd") ?? "",
      weekNumber: body.get("weekNumber") ?? "",
      weekStart: body.get("weekStart") ?? "",
    });

    const values = {
      reportId: String(body.get("reportId") ?? ""),
      weekEnd: String(body.get("weekEnd") ?? ""),
      weekNumber: String(body.get("weekNumber") ?? ""),
      weekStart: String(body.get("weekStart") ?? ""),
    };

    if (!parsed.success) {
      return fail(400, {
        errors: parsed.error.flatten().fieldErrors,
        message: "Check the week fields and try again.",
        values,
      });
    }

    const upload = await readPdfFrom(body, "file");

    if (!upload.ok) {
      return fail(400, {
        errors: {} as Record<string, string[]>,
        message: upload.message,
        values,
      });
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
        errors: {} as Record<string, string[]>,
        message: result.failure.message,
        values,
      });
    }

    redirect(303, `/student/war/${result.value.reportId}`);
  },
} satisfies Actions;
