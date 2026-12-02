import {
  countSchoolDays,
  getActiveTerm,
  listHolidays,
  schoolDayKey,
} from "@catalyst-v2/core/academics";
import type { TermDetail } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";
import { Effect } from "effect";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { requirePermission } from "#lib/server/permission.ts";

import type { HolidayCalendar } from "./calendar.js";

type AdminActor = Awaited<ReturnType<typeof requireAdmin>>["actor"];

export const requireHolidayReader = async (request: Request) => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "term",
    targetType: "term",
  });
  return actor;
};

export const loadActiveTerm = async (actor: AdminActor) => {
  const term = await runServerEffect(getActiveTerm({ actor }));
  if (!term.ok) {
    error(appErrorStatus(term.error), appErrorMessage(term.error));
  }
  return term.value;
};

export const loadHolidayCalendar = async (
  actor: AdminActor,
  term: TermDetail
): Promise<HolidayCalendar> => {
  const calendar = await runServerEffect(
    Effect.all(
      {
        holidays: listHolidays({ actor, termId: term.id }),
        schoolDays: countSchoolDays({
          actor,
          from: term.startsAt,
          to: term.endsAt,
        }),
      },
      { concurrency: "unbounded" }
    )
  );
  if (!calendar.ok) {
    error(appErrorStatus(calendar.error), appErrorMessage(calendar.error));
  }
  return {
    holidays: calendar.value.holidays.map(({ date, id, name }) => ({
      date: schoolDayKey(date),
      id,
      name,
    })),
    schoolDays: calendar.value.schoolDays,
  };
};
