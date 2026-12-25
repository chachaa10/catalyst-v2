import type {
  PostingDetail,
  PostingInput,
  ProgramOption,
} from "@catalyst-v2/core/internships";

import { textOf } from "#lib/server/admin-load.server.ts";

const dateInput = (value: string | null | undefined) =>
  value === null || value === undefined || value.length === 0
    ? ""
    : value.slice(0, 10);

const addDaysInput = (value: string, days: number) => {
  if (value.length === 0) {
    return "";
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime())) {
    return "";
  }

  return new Date(parsed.getTime() + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
};

export const parsePostingForm = (body: FormData) => {
  const workMode: PostingInput["workMode"] =
    textOf(body, "workMode") === "onsite" ? "onsite" : "onsite";

  return {
    applicationDeadline: textOf(body, "applicationDeadline"),
    conditions: textOf(body, "conditions") || null,
    description: textOf(body, "description"),
    endsAt: textOf(body, "endsAt"),
    location: textOf(body, "location"),
    programId: textOf(body, "programId"),
    slots: Number(textOf(body, "slots")),
    startsAt: textOf(body, "startsAt"),
    title: textOf(body, "title"),
    workMode,
  } satisfies PostingInput;
};

export interface PostingFormValues {
  applicationDeadline: string;
  conditions: string;
  description: string;
  endsAt: string;
  location: string;
  programId: string;
  slots: string;
  startsAt: string;
  title: string;
  workMode: string;
}

export const emptyPostingFormValues = (programs: readonly ProgramOption[]) =>
  ({
    applicationDeadline: "",
    conditions: "",
    description: "",
    endsAt: "",
    location: "",
    programId: programs[0]?.id ?? "",
    slots: "1",
    startsAt: "",
    title: "",
    workMode: "onsite",
  }) satisfies PostingFormValues;

export const postingFormValues = (posting: PostingDetail) => {
  const startsAt = dateInput(posting.startsAt);

  return {
    applicationDeadline: dateInput(posting.applicationDeadline),
    conditions: posting.conditions ?? "",
    description: posting.description,
    endsAt: addDaysInput(startsAt, 30),
    location: posting.location,
    programId: posting.programId,
    slots: String(posting.slots),
    startsAt,
    title: posting.title,
    workMode: posting.workMode,
  } satisfies PostingFormValues;
};
