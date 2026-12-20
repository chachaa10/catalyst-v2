import { authorize } from "@core/modules/identity/identity.public";
import {
  contentHashPattern,
  endOfWeek,
  startOfWeek,
  warDayProblems,
  warWeekMaxMinutes,
  weekMinutes,
} from "@core/modules/ojt-records/domain/records-workflow";
import type { WarDayInput } from "@core/modules/ojt-records/domain/records-workflow";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import { DateTime, Effect, Option } from "effect";

import { RecordsWorkflowRepository } from "./ports/records-workflow-repository";

const weekStartOf = (value: string) => {
  const parsed = DateTime.make(value);

  return Option.isNone(parsed)
    ? null
    : startOfWeek(DateTime.toDateUtc(parsed.value));
};

const trimmedOrNull = (value: string | null | undefined) => {
  if (value === null || value === undefined) {
    return null;
  }

  const text = value.trim();

  return text.length > 0 ? text : null;
};

export const listWarReports = Effect.fn("ojt-records.listWarReports")(
  function* listWarReports(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "weekly_report",
      targetType: "weekly_report",
    });
    const repository = yield* RecordsWorkflowRepository;

    return yield* repository.listWarReports({ actorId: input.actor.userId });
  }
);

export const saveWarDraft = Effect.fn("ojt-records.saveWarDraft")(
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
    const weekStart = weekStartOf(input.weekStart);

    if (weekStart === null) {
      return yield* validationError("Enter the week start date.");
    }

    if (input.days.length === 0) {
      return yield* validationError("Enter at least one day.");
    }

    for (const day of input.days) {
      const [firstProblem] = warDayProblems(day, weekStart);

      if (
        firstProblem !== null &&
        firstProblem !== undefined &&
        firstProblem.length > 0
      ) {
        return yield* validationError(firstProblem);
      }
    }

    if (weekMinutes(input.days) > warWeekMaxMinutes) {
      return yield* validationError("The week total is too large.");
    }

    const repository = yield* RecordsWorkflowRepository;

    return yield* repository.saveWarDraft({
      actorId: input.actor.userId,
      days: input.days.map((day) => ({
        ...day,
        workDate: new Date(day.workDate).toISOString(),
      })),
      department: trimmedOrNull(input.department),
      supervisorContact: trimmedOrNull(input.supervisorContact),
      supervisorName: trimmedOrNull(input.supervisorName),
      weekStart: weekStart.toISOString(),
    });
  }
);

export const deleteWarDraft = Effect.fn("ojt-records.deleteWarDraft")(
  function* deleteWarDraft(input: { actor: Actor; weekStart: string }) {
    yield* authorize({
      action: "delete",
      actor: input.actor,
      resource: "weekly_report",
      targetType: "weekly_report",
    });
    const repository = yield* RecordsWorkflowRepository;
    const weekStart = weekStartOf(input.weekStart);

    return yield* repository.deleteWarDraft({
      actorId: input.actor.userId,
      weekStart: weekStart === null ? "Invalid Date" : weekStart.toISOString(),
    });
  }
);

export const submitSignedWar = Effect.fn("ojt-records.submitSignedWar")(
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

    const weekStart = weekStartOf(input.weekStart);

    if (weekStart === null) {
      return yield* validationError("Enter the week start date.");
    }

    if (input.documentId.trim().length === 0) {
      return yield* validationError("Attach the signed report.");
    }

    const repository = yield* RecordsWorkflowRepository;

    return yield* repository.submitSignedWar({
      actorId: input.actor.userId,
      contentSha256: hash,
      documentId: input.documentId.trim(),
      weekStart: weekStart.toISOString(),
    });
  }
);

export const decideWar = Effect.fn("ojt-records.decideWar")(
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

    const repository = yield* RecordsWorkflowRepository;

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

export const listWarQueue = Effect.fn("ojt-records.listWarQueue")(
  function* listWarQueue(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "weekly_report",
      targetType: "war_submission",
    });
    const repository = yield* RecordsWorkflowRepository;

    return yield* repository.listWarQueue({ actor: input.actor });
  }
);

export const warWeekEnd = (weekStart: string) =>
  endOfWeek(startOfWeek(new Date(weekStart))).toISOString();
