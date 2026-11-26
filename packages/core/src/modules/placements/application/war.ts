import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import {
  contentHashPattern,
  endOfWeek,
  startOfWeek,
  warDayProblems,
  warWeekMaxMinutes,
  weekMinutes,
  weekNumberFor,
} from "../domain/lcc-workflow";
import type { WarDayInput } from "../domain/lcc-workflow";
import { PlacementWorkflowRepository } from "./ports/placement-workflow-repository";

/** The student reads the own WAR drafts and signed submissions. */
export const listWarReports = Effect.fn("placements.listWarReports")(
  function* listWarReports(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "weekly_report",
      targetType: "weekly_report",
    });
    const repository = yield* PlacementWorkflowRepository;
    return yield* repository.listWarReports({ actorId: input.actor.userId });
  }
);

/**
 * The student writes a WAR draft for one week.
 * The draft holds the daily minutes. The weekly total is their sum.
 */
export const saveWarDraft = Effect.fn("placements.saveWarDraft")(
  function* saveWarDraft(input: {
    actor: Actor;
    days: readonly WarDayInput[];
    department?: string | null;
    supervisorContact?: string | null;
    supervisorName?: string | null;
    weekStart: string;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "weekly_report",
      targetType: "weekly_report",
    });
    const weekStart = startOfWeek(new Date(input.weekStart));
    if (Number.isNaN(weekStart.getTime())) {
      return yield* validationError("Enter the week start date.");
    }
    if (input.days.length === 0) {
      return yield* validationError("Enter at least one day.");
    }
    for (const day of input.days) {
      const [firstProblem] = warDayProblems(day, weekStart);
      if (firstProblem) {
        return yield* validationError(firstProblem);
      }
    }
    if (weekMinutes(input.days) > warWeekMaxMinutes) {
      return yield* validationError("The week total is too large.");
    }
    const repository = yield* PlacementWorkflowRepository;
    return yield* repository.saveWarDraft({
      actorId: input.actor.userId,
      days: input.days.map((day) => ({
        ...day,
        workDate: new Date(day.workDate).toISOString(),
      })),
      department: input.department?.trim() || null,
      supervisorContact: input.supervisorContact?.trim() || null,
      supervisorName: input.supervisorName?.trim() || null,
      weekStart: weekStart.toISOString(),
    });
  }
);

/** The student deletes a draft that carries no signed copy. */
export const deleteWarDraft = Effect.fn("placements.deleteWarDraft")(
  function* deleteWarDraft(input: { actor: Actor; weekStart: string }) {
    yield* authorize({
      action: "delete",
      actor: input.actor,
      resource: "weekly_report",
      targetType: "weekly_report",
    });
    const repository = yield* PlacementWorkflowRepository;
    return yield* repository.deleteWarDraft({
      actorId: input.actor.userId,
      weekStart: startOfWeek(new Date(input.weekStart)).toISOString(),
    });
  }
);

/**
 * The student uploads the signed WAR.
 * The same content never counts twice. A new revision of one week replaces the
 * review, and the earlier decision stays in the history.
 */
export const submitSignedWar = Effect.fn("placements.submitSignedWar")(
  function* submitSignedWar(input: {
    actor: Actor;
    contentSha256: string;
    documentId: string;
    weekStart: string;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "weekly_report",
      targetType: "war_submission",
    });
    const hash = input.contentSha256.trim().toLowerCase();
    if (!contentHashPattern.test(hash)) {
      return yield* validationError("The file hash is not valid.");
    }
    const weekStart = startOfWeek(new Date(input.weekStart));
    if (Number.isNaN(weekStart.getTime())) {
      return yield* validationError("Enter the week start date.");
    }
    if (input.documentId.trim().length === 0) {
      return yield* validationError("Attach the signed report.");
    }
    const repository = yield* PlacementWorkflowRepository;
    return yield* repository.submitSignedWar({
      actorId: input.actor.userId,
      contentSha256: hash,
      documentId: input.documentId.trim(),
      weekNumber: weekNumberFor(weekStart, weekStart),
      weekStart: weekStart.toISOString(),
    });
  }
);

/** The adviser records the hours from the signed copy, or returns it. */
export const decideWar = Effect.fn("placements.decideWar")(
  function* decideWar(input: {
    actor: Actor;
    decision: "record" | "return";
    reason?: string | null;
    recordedMinutes?: number | null;
    submissionId: string;
  }) {
    yield* authorize({
      action: "decide",
      actor: input.actor,
      resource: "weekly_report",
      targetId: input.submissionId,
      targetType: "war_submission",
    });
    if (input.decision === "record") {
      const minutes = input.recordedMinutes ?? -1;
      if (!Number.isInteger(minutes) || minutes < 0) {
        return yield* validationError("Enter the signed minutes.");
      }
      if (minutes > warWeekMaxMinutes) {
        return yield* validationError("The signed minutes are too large.");
      }
    } else if ((input.reason ?? "").trim().length < 5) {
      return yield* validationError(
        "Write a reason with 5 characters or more."
      );
    }
    const repository = yield* PlacementWorkflowRepository;
    return yield* repository.decideWar({
      actor: input.actor,
      decision: input.decision,
      reason: input.reason?.trim() ?? "",
      recordedMinutes:
        input.decision === "record" ? (input.recordedMinutes ?? null) : null,
      submissionId: input.submissionId,
    });
  }
);

/** The adviser queue of signed WARs that wait for a decision. */
export const listWarQueue = Effect.fn("placements.listWarQueue")(
  function* listWarQueue(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "weekly_report",
      targetType: "war_submission",
    });
    const repository = yield* PlacementWorkflowRepository;
    return yield* repository.listWarQueue({ actor: input.actor });
  }
);

/** The week end is the sixth day after the start. */
export const warWeekEnd = (weekStart: string): string =>
  endOfWeek(startOfWeek(new Date(weekStart))).toISOString();
