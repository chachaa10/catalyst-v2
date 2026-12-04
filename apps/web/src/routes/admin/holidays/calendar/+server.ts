import { error } from "@sveltejs/kit";

import {
  loadActiveTerm,
  loadHolidayCalendar,
  requireHolidayReader,
} from "@/routes/admin/holidays/calendar.server.js";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ request, url }) => {
  const actor = await requireHolidayReader(request);

  if (actor.assignmentId !== url.searchParams.get("assignment")) {
    error(403, "The active role changed. Reopen Holidays.");
  }

  const term = await loadActiveTerm(actor);

  if (!term || term.id !== url.searchParams.get("term")) {
    error(409, "The active term changed. Reopen Holidays.");
  }

  return Response.json(await loadHolidayCalendar(actor, term), {
    headers: { "cache-control": "private, no-store" },
  });
};
