import { applyAction, deserialize } from "$app/forms";
import { z } from "zod";

import { settle } from "#lib/settle.ts";

export type DraftWrite =
  | { ok: true; outcome: DraftOutcome }
  | { ok: false; failure: DraftFailure };

const draftOutcomeSchema = z.discriminatedUnion("status", [
  z.object({
    kind: z.enum(["saved", "deleted", "signed"]),
    message: z.string().optional(),
    reportId: z.string(),
    status: z.literal("changed"),
  }),
  z.object({
    kind: z.literal("saved"),
    reportId: z.string(),
    status: z.literal("unchanged"),
  }),
]);

const draftFailureSchema = z.object({
  error: z.string(),
  errors: z.record(z.string(), z.array(z.string())).optional(),
  values: z
    .object({
      department: z.string(),
      days: z.array(
        z.object({
          accomplishments: z.string(),
          hours: z.number(),
          minutes: z.number(),
          timeRanges: z.array(z.object({ end: z.string(), start: z.string() })),
        })
      ),
      reportId: z.string(),
      supervisorContact: z.string(),
      supervisorName: z.string(),
      weekEnd: z.string(),
      weekNumber: z.number(),
      weekStart: z.string(),
    })
    .optional(),
});

type DraftFailure = z.infer<typeof draftFailureSchema>;

type DraftOutcome = z.infer<typeof draftOutcomeSchema>;

const serializedActionSchema = z.discriminatedUnion("type", [
  z.object({
    data: z.object({ outcome: draftOutcomeSchema }),
    type: z.literal("success"),
  }),
  z.object({
    data: z.object({
      error: z.string(),
      errors: z.record(z.string(), z.array(z.string())).optional(),
    }),
    type: z.literal("failure"),
  }),
  z.object({
    location: z.string(),
    status: z.number(),
    type: z.literal("redirect"),
  }),
  z.object({
    error: z.string(),
    type: z.literal("error"),
  }),
]);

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
) => {
  const body = value
    ? draftBody(value, assignmentId)
    : new URLSearchParams({ assignment: assignmentId });

  const result = await settle(async () => {
    const response = await fetch(action, {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });

    const raw: unknown = deserialize(await response.text());
    const parsed = serializedActionSchema.safeParse(raw);

    return parsed.success ? parsed.data : null;
  });

  if (!result.ok || result.value === null) {
    return {
      ok: false,
      failure: { error: "Could not save the draft. Try again." },
    };
  }

  if (result.value.type === "success") {
    const data: unknown = result.value.data;
    const parsed = z.object({ outcome: draftOutcomeSchema }).safeParse(data);

    return parsed.success
      ? { ok: true, outcome: parsed.data.outcome }
      : {
          ok: false,
          failure: { error: "Could not save the draft. Try again." },
        };
  }

  if (result.value.type === "failure") {
    const data: unknown = result.value.data;
    const parsed = draftFailureSchema.safeParse(data);

    return parsed.success
      ? { ok: false, failure: parsed.data satisfies DraftFailure }
      : {
          ok: false,
          failure: { error: "Could not save the draft. Try again." },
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
