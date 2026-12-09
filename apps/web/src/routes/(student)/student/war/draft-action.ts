import { z } from "zod";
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
    const number = z.number().safeParse(part);

    if (number.success) {
      name = `${name}[${number.data}]`;

      continue;
    }

    const text = z.string().safeParse(part);
    const key = text.success ? text.data : String(part);
    name = index === 0 ? key : `${name}.${key}`;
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

  const row = days[Number(matched["day"])];
  const index = Number(matched["range"]);
  const current = row?.timeRanges[index];

  if (
    row === undefined ||
    current === undefined ||
    (matched["key"] !== "start" && matched["key"] !== "end")
  ) {
    return true;
  }

  row.timeRanges[index] = { ...current, [matched["key"]]: entry };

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

  const key = matched["key"] ?? "";
  const row = days[Number(matched["day"])];

  if (row === undefined) {
    return true;
  }

  if (key === "hours" || key === "minutes") {
    row[key] = entry === "" ? 0 : Number(entry);
  } else if (key === "accomplishments") {
    row.accomplishments = entry;
  }

  return true;
};

export const draftFromForm = (form: FormData) => {
  const days = Array.from({ length: 7 }, emptyDay);
  const values: Record<string, string> = {};

  for (const [name, entry] of form.entries()) {
    const parsed = z.string().safeParse(entry);

    if (!parsed.success) {
      continue;
    }

    if (
      parseRange(days, name, parsed.data) ||
      parseDay(days, name, parsed.data)
    ) {
      continue;
    }

    values[name] = parsed.data;
  }

  const number = (name: string) =>
    values[name] === undefined || values[name] === ""
      ? 0
      : Number(values[name]);

  return {
    department: values["department"] ?? "",
    days,
    reportId: values["reportId"] ?? "",
    supervisorContact: values["supervisorContact"] ?? "",
    supervisorName: values["supervisorName"] ?? "",
    weekEnd: values["weekEnd"] ?? "",
    weekNumber: number("weekNumber"),
    weekStart: values["weekStart"] ?? "",
  } satisfies WarDraftInput;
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
    hours: day.hours || 0,
    minutes: day.minutes || 0,
    timeRanges: day.timeRanges.filter(
      (range) => range.start.trim() !== "" || range.end.trim() !== ""
    ),
  })),
});

export const sameDraft = (saved: WarDraftInput, next: WarDraftInput) =>
  JSON.stringify(normalize(saved)) === JSON.stringify(normalize(next));
