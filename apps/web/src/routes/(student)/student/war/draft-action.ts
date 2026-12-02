/** FormData parsing and action results for the weekly report draft editor. */
import type { ZodError } from "zod";

import type { WarDraftInput } from "#lib/server/ojt/war-draft.server.js";

export interface DraftFailure {
  error: string;
  errors?: Record<string, string[]>;
  values?: WarDraftInput;
}

export type DraftOutcome =
  | {
      status: "changed";
      reportId: string;
      kind: "saved" | "deleted" | "signed";
      message?: string;
    }
  | { status: "unchanged"; reportId: string; kind: "saved" };

const fieldName = (path: PropertyKey[]) => {
  let name = "";
  for (const [index, part] of path.entries()) {
    if (typeof part === "number") {
      name = `${name}[${part}]`;
    } else {
      const key = String(part);
      name = index === 0 ? key : `${name}.${key}`;
    }
  }
  return name;
};

const emptyDay = () => ({
  accomplishments: "",
  hours: 0,
  minutes: 0,
  timeRanges: [{ end: "", start: "" }],
});

const dayField = /^days\[(?<day>\d+)\]\.(?<key>\w+)$/u;
const rangeField =
  /^days\[(?<day>\d+)\]\.timeRanges\[(?<range>\d+)\]\.(?<key>\w+)$/u;

const parseRange = (
  days: ReturnType<typeof emptyDay>[],
  name: string,
  entry: string
) => {
  const matched = rangeField.exec(name)?.groups;
  if (!matched) {
    return false;
  }
  const row = days[Number(matched.day)];
  const index = Number(matched.range);
  const current = row?.timeRanges[index];
  if (!row || !current || (matched.key !== "start" && matched.key !== "end")) {
    return true;
  }
  row.timeRanges[index] = { ...current, [matched.key]: entry };
  return true;
};

const parseDay = (
  days: ReturnType<typeof emptyDay>[],
  name: string,
  entry: string
) => {
  const matched = dayField.exec(name)?.groups;
  if (!matched) {
    return false;
  }
  const { key } = matched;
  const row = days[Number(matched.day)];
  if (!row) {
    return true;
  }
  if (key === "hours" || key === "minutes") {
    row[key] = entry === "" ? 0 : Number(entry);
  } else if (key === "accomplishments") {
    row.accomplishments = entry;
  }
  return true;
};

/** Read the bracket-named fields that a TanStack form renders. */
export const draftFromForm = (form: FormData): WarDraftInput => {
  const days = Array.from({ length: 7 }, emptyDay);
  const values: Record<string, string> = {};

  for (const [name, entry] of form.entries()) {
    if (typeof entry !== "string") {
      continue;
    }
    if (parseRange(days, name, entry) || parseDay(days, name, entry)) {
      continue;
    }
    values[name] = entry;
  }

  const number = (name: string) =>
    values[name] === undefined || values[name] === ""
      ? 0
      : Number(values[name]);

  return {
    department: values.department ?? "",
    days,
    reportId: values.reportId ?? "",
    supervisorContact: values.supervisorContact ?? "",
    supervisorName: values.supervisorName ?? "",
    weekEnd: values.weekEnd ?? "",
    weekNumber: number("weekNumber"),
    weekStart: values.weekStart ?? "",
  };
};

export const draftErrors = (error: ZodError) => {
  const errors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const name = fieldName(issue.path);
    const key = name.length > 0 ? name : "form";
    const rows = errors[key] ?? [];
    rows.push(issue.message);
    errors[key] = rows;
  }
  return errors;
};

const normalize = (value: WarDraftInput) => ({
  ...value,
  days: value.days.map((day) => ({
    ...day,
    hours: Number(day.hours) || 0,
    minutes: Number(day.minutes) || 0,
    timeRanges: day.timeRanges.filter(
      (range) => range.start.trim() !== "" || range.end.trim() !== ""
    ),
  })),
});

/** Compare a saved draft with the incoming values. Ignore empty ranges. */
export const sameDraft = (saved: WarDraftInput, next: WarDraftInput) =>
  JSON.stringify(normalize(saved)) === JSON.stringify(normalize(next));
