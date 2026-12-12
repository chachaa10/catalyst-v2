import { Result, Schema, SchemaGetter } from "effect";

import { formatDate } from "./format.js";

export type ClearanceDecision = "cleared" | "returned";

export const returnReasonMinLength = 10;

const isCount = (revision: number) =>
  Number.isSafeInteger(revision) && revision > 0;

interface ClearanceDecisionValues {
  decision: ClearanceDecision;
  endsAt: string;

  expectedRevision: number | null;
  reason: string;
  startsAt: string;
  supervisorName: string;
}

interface ClearanceDecisionCheck {
  fieldErrors: Record<string, string>;
  ok: boolean;
  values: ClearanceDecisionValues;
}

export interface ClearanceDecisionInput {
  decision: unknown;
  endsAt: unknown;
  expectedRevision: unknown;
  reason: unknown;
  startsAt: unknown;
  supervisorName: unknown;
}

const trimmedText = Schema.String.pipe(
  Schema.decode({
    decode: SchemaGetter.transform((value: string) => value.trim()),
    encode: SchemaGetter.transform((value: string) => value.trim()),
  })
);

const textOf = (cause: unknown) => {
  const parsed = Schema.decodeUnknownResult(trimmedText)(cause);

  return Result.isSuccess(parsed) ? parsed.success : "";
};

const calendarDay = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    return null;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 0) - 1, day ?? 0));

  const isDay =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === (month ?? 0) - 1 &&
    date.getUTCDate() === day;

  return isDay ? value : null;
};

export const missingRevisionMessage =
  "Reload the folder. The decision needs the copy that waits for a check.";

export const checkClearanceDecision = (input: ClearanceDecisionInput) => {
  const fieldErrors: Record<string, string> = {};

  const decision: ClearanceDecision =
    input.decision === "cleared" ? "cleared" : "returned";

  const expectedRevision = expectedRevisionOf(input.expectedRevision);
  const reason = textOf(input.reason);
  const supervisorName = textOf(input.supervisorName);
  const startsAt = calendarDay(textOf(input.startsAt)) ?? "";
  const endsAt = calendarDay(textOf(input.endsAt)) ?? "";

  if (expectedRevision === null) {
    fieldErrors["expectedRevision"] = missingRevisionMessage;
  }

  if (decision === "returned") {
    if (reason.length < returnReasonMinLength) {
      fieldErrors["reason"] =
        `Name the item to correct in ${returnReasonMinLength} characters or more.`;
    }

    const returnedCheck: ClearanceDecisionCheck = {
      fieldErrors,
      ok: Object.keys(fieldErrors).length === 0,
      values: {
        decision,
        endsAt,
        expectedRevision,
        reason,
        startsAt,
        supervisorName,
      },
    };

    return returnedCheck;
  }

  if (startsAt === "") {
    fieldErrors["startsAt"] = "Enter the OJT start date.";
  }

  if (endsAt === "") {
    fieldErrors["endsAt"] = "Enter the OJT end date.";
  } else if (startsAt !== "" && endsAt <= startsAt) {
    fieldErrors["endsAt"] = "The end date must follow the start date.";
  }

  if (supervisorName.length < 2) {
    fieldErrors["supervisorName"] = "Enter the company supervisor name.";
  }

  const clearedCheck: ClearanceDecisionCheck = {
    fieldErrors,
    ok: Object.keys(fieldErrors).length === 0,
    values: {
      decision,
      endsAt,
      expectedRevision,
      reason,
      startsAt,
      supervisorName,
    },
  };

  return clearedCheck;
};

export const expectedRevisionOf = (cause: unknown) => {
  const parsedNumber = Schema.decodeUnknownResult(Schema.Finite)(cause);

  if (Result.isSuccess(parsedNumber)) {
    return isCount(parsedNumber.success) ? parsedNumber.success : null;
  }

  const raw = textOf(cause);

  if (!/^\d+$/u.test(raw)) {
    return null;
  }

  const revision = Number(raw);

  return isCount(revision) ? revision : null;
};

export const clearanceDecisionEffect = (input: {
  companyName: string;
  decision: ClearanceDecision;
  endsAt: string;
  startsAt: string;
  studentName: string;
}) => {
  if (input.decision === "returned") {
    return `Return the folder to ${input.studentName}. The student reads the reason beside the checklist. The student sends the full corrected set. OJT cannot start before clearance.`;
  }

  return `Clear ${input.studentName} to start OJT at ${input.companyName} from ${formatDate(
    input.startsAt
  )} to ${formatDate(
    input.endsAt
  )}. The adviser writes one clearance decision. The student can start OJT.`;
};

export const clearanceDecisionNotice = (decision: ClearanceDecision) =>
  decision === "cleared"
    ? "The student is cleared to start. An accepted offer alone never starts OJT."
    : "The folder is back with the student. OJT cannot start before clearance.";
