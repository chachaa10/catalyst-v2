/** Browser transport for the weekly draft actions. */
import { applyAction, deserialize } from "$app/forms";

import { settle } from "#lib/settle.ts";

import type { DraftFailure, DraftOutcome } from "./draft-action.js";

export type DraftWrite =
  | { ok: true; outcome: DraftOutcome }
  | { ok: false; failure: DraftFailure };

interface DraftValue {
  department: string;
  days: {
    accomplishments: string;
    hours: number;
    minutes: number;
    timeRanges: { end: string; start: string }[];
  }[];
  reportId: string;
  supervisorContact: string;
  supervisorName: string;
  weekEnd: string;
  weekNumber: number;
  weekStart: string;
}

/** Write the bracket names that the server parser reads. */
export const draftBody = (value: DraftValue, assignmentId: string) => {
  const body = new URLSearchParams({ assignment: assignmentId });
  for (const [key, field] of Object.entries(value)) {
    if (key === "days") {
      continue;
    }
    body.set(key, String(field));
  }
  for (const [dayIndex, day] of value.days.entries()) {
    body.set(`days[${dayIndex}].accomplishments`, day.accomplishments);
    body.set(`days[${dayIndex}].hours`, String(day.hours));
    body.set(`days[${dayIndex}].minutes`, String(day.minutes));
    for (const [rangeIndex, range] of day.timeRanges.entries()) {
      body.set(
        `days[${dayIndex}].timeRanges[${rangeIndex}].start`,
        range.start
      );
      body.set(`days[${dayIndex}].timeRanges[${rangeIndex}].end`, range.end);
    }
  }
  return body;
};

export const sendDraftAction = async (
  action: string,
  assignmentId: string,
  value?: DraftValue
): Promise<DraftWrite> => {
  const body = value
    ? draftBody(value, assignmentId)
    : new URLSearchParams({ assignment: assignmentId });
  const result = await settle(async () => {
    const response = await fetch(action, {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });
    return deserialize<{ outcome: DraftOutcome }, Record<string, unknown>>(
      await response.text()
    );
  });

  if (!result.ok) {
    return {
      ok: false,
      failure: { error: "Could not save the draft. Try again." },
    };
  }
  if (result.value.type === "success" && result.value.data) {
    return { ok: true, outcome: result.value.data.outcome };
  }
  if (result.value.type === "failure" && result.value.data) {
    return {
      ok: false,
      failure: result.value.data as unknown as DraftFailure,
    };
  }
  if (result.value.type === "redirect") {
    await applyAction(result.value);
  }
  return {
    ok: false,
    failure: { error: "Could not save the draft. Try again." },
  };
};
