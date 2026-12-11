import type { Actor } from "@catalyst-v2/core/identity";

import { manilaDateTimeToIso } from "#lib/ojt/manila.js";

import {
  decideNarrativeReport,
  listAdviserPrograms,
  recordWarHours,
  returnWar,
  setProgramHoursTarget,
} from "./adviser.server.js";
import type { OjtFailure, OjtResult } from "./result.server.js";

/**
 * Logic re-extracted from deleted route server files (UI removal audit).
 * Sources:
 *  - (adviser)/adviser/war/[id]/+page.server.ts
 *  - (adviser)/adviser/placements/[id]/+page.server.ts
 *  - (adviser)/adviser/programs/+page.server.ts
 *  - (adviser)/adviser/announcements/+page.server.ts
 * Core decideWar/decideNarrativeReport only require a 5-character reason
 * and do not validate the hours/minutes split; the stricter route-level
 * validation below (10-char reasons, minutes 0-59, positive total) was
 * unique to the routes.
 */

const failure = (code: OjtFailure["code"], message: string): OjtFailure => ({
  code,
  message,
});

export const parseWarHours = (
  hoursRaw: unknown,
  minutesRaw: unknown
): OjtResult<{ minutes: number }> => {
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
    };
  }
  return { ok: true, value: { minutes: hours * 60 + minutes } };
};

export const recordAdviserWarHours = async (
  actor: Actor,
  submissionId: string,
  hoursRaw: unknown,
  minutesRaw: unknown
): Promise<OjtResult<null>> => {
  const parsed = parseWarHours(hoursRaw, minutesRaw);
  if (!parsed.ok) {
    return parsed;
  }
  const result = await recordWarHours({
    actor,
    minutes: parsed.value.minutes,
    submissionId,
  });
  return result.ok
    ? { ok: true, value: null }
    : { failure: ("failure" in result ? result.failure : { code: "INTERNAL", message: "The request failed. Try again." }) as OjtFailure, ok: false };
};

/** war/[id] returnForCorrection: reason must be at least 10 characters. */
export const returnAdviserWar = async (
  actor: Actor,
  submissionId: string,
  reasonRaw: string
): Promise<OjtResult<null>> => {
  const reason = reasonRaw.trim();
  if (reason.length < 10) {
    return {
      failure: failure(
        "VALIDATION",
        "Name the problem in 10 characters or more. The student reads it."
      ),
      ok: false,
    };
  }
  const result = await returnWar({ actor, reason, submissionId });
  return result.ok
    ? { ok: true, value: null }
    : { failure: ("failure" in result ? result.failure : { code: "INTERNAL", message: "The request failed. Try again." }) as OjtFailure, ok: false };
};

/** placements/[id] decideNarrative: a returned report needs a 10-char reason. */
export const decideAdviserNarrative = async (
  actor: Actor,
  input: {
    decision: "accepted" | "returned";
    reason: string;
    submissionId: string;
  }
): Promise<OjtResult<null>> => {
  const reason = input.reason.trim();
  if (input.decision === "returned" && reason.length < 10) {
    return {
      failure: failure(
        "VALIDATION",
        "Name the problem in 10 characters or more. The student reads it."
      ),
      ok: false,
    };
  }
  const result = await decideNarrativeReport({
    actor,
    decision: input.decision,
    reason,
    submissionId: input.submissionId,
  });
  return result.ok
    ? { ok: true, value: null }
    : { failure: ("failure" in result ? result.failure : { code: "INTERNAL", message: "The request failed. Try again." }) as OjtFailure, ok: false };
};

/** programs save: hours are stored as minutes; unchanged target is a no-op. */
export const setAdviserProgramTargetIfChanged = async (
  actor: Actor,
  programId: string,
  hours: number
): Promise<OjtResult<{ changed: boolean }>> => {
  const minutes = hours * 60;
  const current = await listAdviserPrograms({ actor });
  const row = current.ok
    ? current.value.find((program) => program.id === programId)
    : undefined;
  if (row?.targetMinutes === minutes) {
    return { ok: true, value: { changed: false } };
  }
  const result = await setProgramHoursTarget({ actor, minutes, programId });
  if (!result.ok) {
    return { failure: ("failure" in result ? result.failure : { code: "INTERNAL", message: "The request failed. Try again." }) as OjtFailure, ok: false };
  }
  return { ok: true, value: { changed: true } };
};

/**
 * announcements readFields: a non-empty endsAt must parse as a Manila
 * date-time; empty means no expiry (null).
 */
export const parseAnnouncementEndsAt = (
  endsAtRaw: string
): OjtResult<{ endsAt: string | null }> => {
  const endsAt = endsAtRaw.trim();
  if (endsAt.length === 0) {
    return { ok: true, value: { endsAt: null } };
  }
  const iso = manilaDateTimeToIso(endsAt);
  if (iso === null) {
    return {
      failure: failure("VALIDATION", "Enter a valid end date."),
      ok: false,
    };
  }
  return { ok: true, value: { endsAt: iso } };
};
