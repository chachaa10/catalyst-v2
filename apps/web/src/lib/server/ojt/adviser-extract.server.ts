import type { Actor } from "@catalyst-v2/core/identity";

import { manilaDateTimeToIso } from "#lib/features/ojt/manila.js";

import {
  decideNarrativeReport,
  listAdviserPrograms,
  recordWarHours,
  returnWar,
  setProgramHoursTarget,
} from "./adviser.server.js";
import type { OjtFailure, OjtResult } from "./result.server.js";

const failure = (code: OjtFailure["code"], message: string) => ({
  code,
  message,
});

export type WarHoursRaw = FormDataEntryValue | number | null | undefined;

export const parseWarHours = (
  hoursRaw: WarHoursRaw,
  minutesRaw: WarHoursRaw
) => {
  const hours = Math.trunc(Number(hoursRaw ?? "0"));
  const minutes = Math.trunc(Number(minutesRaw ?? "0"));

  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    hours < 0 ||
    minutes < 0 ||
    minutes > 59 ||
    hours * 60 + minutes === 0
  ) {
    return {
      failure: failure(
        "VALIDATION",
        "Enter the total hours and minutes that the signed report shows."
      ),
      ok: false,
    } satisfies OjtResult<{ minutes: number }>;
  }

  return {
    ok: true,
    value: { minutes: hours * 60 + minutes },
  } satisfies OjtResult<{ minutes: number }>;
};

export const recordAdviserWarHours = async (
  actor: Actor,
  submissionId: string,
  hoursRaw: WarHoursRaw,
  minutesRaw: WarHoursRaw
) => {
  const parsed = parseWarHours(hoursRaw, minutesRaw);

  if (!parsed.ok) {
    return parsed satisfies OjtResult<null>;
  }

  const result = await recordWarHours({
    actor,
    minutes: parsed.value.minutes,
    submissionId,
  });

  return result.ok
    ? ({ ok: true, value: null } satisfies OjtResult<null>)
    : ({
        failure:
          "failure" in result
            ? result.failure
            : {
                code: "INTERNAL",
                message: "The request failed. Try again.",
              },
        ok: false,
      } satisfies OjtResult<null>);
};

export const returnAdviserWar = async (
  actor: Actor,
  submissionId: string,
  reasonRaw: string
) => {
  const reason = reasonRaw.trim();

  if (reason.length < 10) {
    return {
      failure: failure(
        "VALIDATION",
        "Name the problem in 10 characters or more. The student reads it."
      ),
      ok: false,
    } satisfies OjtResult<null>;
  }

  const result = await returnWar({ actor, reason, submissionId });

  return result.ok
    ? ({ ok: true, value: null } satisfies OjtResult<null>)
    : ({
        failure:
          "failure" in result
            ? result.failure
            : {
                code: "INTERNAL",
                message: "The request failed. Try again.",
              },
        ok: false,
      } satisfies OjtResult<null>);
};

export const decideAdviserNarrative = async (
  actor: Actor,
  input: {
    decision: "accepted" | "returned";
    reason: string;
    submissionId: string;
  }
) => {
  const reason = input.reason.trim();

  if (input.decision === "returned" && reason.length < 10) {
    return {
      failure: failure(
        "VALIDATION",
        "Name the problem in 10 characters or more. The student reads it."
      ),
      ok: false,
    } satisfies OjtResult<null>;
  }

  const result = await decideNarrativeReport({
    actor,
    decision: input.decision,
    reason,
    submissionId: input.submissionId,
  });

  return result.ok
    ? ({ ok: true, value: null } satisfies OjtResult<null>)
    : ({
        failure:
          "failure" in result
            ? result.failure
            : {
                code: "INTERNAL",
                message: "The request failed. Try again.",
              },
        ok: false,
      } satisfies OjtResult<null>);
};

export const setAdviserProgramTargetIfChanged = async (
  actor: Actor,
  programId: string,
  hours: number
) => {
  const minutes = hours * 60;
  const current = await listAdviserPrograms({ actor });

  const row = current.ok
    ? current.value.find((program) => program.id === programId)
    : undefined;

  if (row?.targetMinutes === minutes) {
    return {
      ok: true,
      value: { changed: false },
    } satisfies OjtResult<{ changed: boolean }>;
  }

  const result = await setProgramHoursTarget({ actor, minutes, programId });

  if (!result.ok) {
    return {
      failure:
        "failure" in result
          ? result.failure
          : {
              code: "INTERNAL",
              message: "The request failed. Try again.",
            },
      ok: false,
    } satisfies OjtResult<{ changed: boolean }>;
  }

  return {
    ok: true,
    value: { changed: true },
  } satisfies OjtResult<{ changed: boolean }>;
};

export const parseAnnouncementEndsAt = (endsAtRaw: string) => {
  const endsAt = endsAtRaw.trim();

  if (endsAt.length === 0) {
    return {
      ok: true,
      value: { endsAt: null },
    } satisfies OjtResult<{ endsAt: string | null }>;
  }

  const iso = manilaDateTimeToIso(endsAt);

  if (iso === null) {
    return {
      failure: failure("VALIDATION", "Enter a valid end date."),
      ok: false,
    } satisfies OjtResult<{ endsAt: string | null }>;
  }

  return {
    ok: true,
    value: { endsAt: iso },
  } satisfies OjtResult<{ endsAt: string | null }>;
};
