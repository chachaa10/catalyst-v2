import {
  contentHashPattern,
  endOfWeek,
  startOfWeek,
  warDayProblemReasons,
  warWeekMaxMinutes,
  weekMinutes,
} from "@core/modules/ojt-records/domain/records-workflow";
import type { WarDayInput } from "@core/modules/ojt-records/domain/records-workflow";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Option } from "effect";

import { queueOjtStudentNotices, recordOjtAudits } from "./ojt-event-recording";
import { authorizeOjtRecords as authorize } from "./ojt-records-authorize";
import { ojtRecordsValidationError } from "./ojt-records-errors";
import { RecordsWorkflowRepository } from "./ports/records-workflow-repository";
import { inOjtRecordsTransaction } from "./transaction";
import { reconcilePlacementCreditRelease } from "./work-records";

const weekStartOf = (value: string) => {
  const parsed = DateTime.make(value);

  if (
    Option.isNone(parsed) ||
    !/^\d{4}-\d{2}-\d{2}$/u.test(value) ||
    DateTime.toDateUtc(parsed.value).toISOString().slice(0, 10) !== value
  ) {
    return null;
  }

  return startOfWeek(DateTime.toDateUtc(parsed.value));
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
      return yield* ojtRecordsValidationError("war_week_start_required", {
        field: "weekStart",
      });
    }

    if (input.days.length === 0) {
      return yield* ojtRecordsValidationError("war_days_required");
    }

    for (const day of input.days) {
      const [firstProblem] = warDayProblemReasons(day, weekStart);

      if (firstProblem !== undefined) {
        return yield* ojtRecordsValidationError(firstProblem.reason);
      }
    }

    if (weekMinutes(input.days) > warWeekMaxMinutes) {
      return yield* ojtRecordsValidationError("war_week_total_too_large");
    }

    const repository = yield* RecordsWorkflowRepository;

    return yield* inOjtRecordsTransaction(
      "save_draft",
      Effect.gen(function* saveWarDraftTransaction() {
        const outcome = yield* repository.saveWarDraft({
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

        yield* recordOjtAudits(outcome.auditEvents, "save_draft");

        return outcome.report;
      })
    );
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

    return yield* inOjtRecordsTransaction(
      "delete_draft",
      Effect.gen(function* deleteWarDraftTransaction() {
        const outcome = yield* repository.deleteWarDraft({
          actorId: input.actor.userId,
          weekStart:
            weekStart === null ? "Invalid Date" : weekStart.toISOString(),
        });

        yield* recordOjtAudits(outcome.auditEvents, "delete_draft");

        return { placementId: outcome.placementId };
      })
    );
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
      return yield* ojtRecordsValidationError("war_hash_invalid", {
        field: "contentSha256",
      });
    }

    const weekStart = weekStartOf(input.weekStart);

    if (weekStart === null) {
      return yield* ojtRecordsValidationError("war_week_start_required", {
        field: "weekStart",
      });
    }

    if (input.documentId.trim().length === 0) {
      return yield* ojtRecordsValidationError("signed_report_required", {
        field: "documentId",
      });
    }

    const repository = yield* RecordsWorkflowRepository;

    return yield* inOjtRecordsTransaction(
      "submit_signed_report",
      Effect.gen(function* submitSignedWarTransaction() {
        const outcome = yield* repository.submitSignedWar({
          actorId: input.actor.userId,
          contentSha256: hash,
          documentId: input.documentId.trim(),
          weekStart: weekStart.toISOString(),
        });

        yield* recordOjtAudits(outcome.auditEvents, "submit_signed_report");

        return outcome.report;
      })
    );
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
      if (
        input.recordedMinutes !== undefined &&
        input.recordedMinutes !== null &&
        (!Number.isInteger(input.recordedMinutes) || input.recordedMinutes < 0)
      ) {
        return yield* ojtRecordsValidationError("signed_minutes_required", {
          field: "recordedMinutes",
        });
      }

      if (
        input.recordedMinutes !== undefined &&
        input.recordedMinutes !== null &&
        input.recordedMinutes > warWeekMaxMinutes
      ) {
        return yield* ojtRecordsValidationError("signed_minutes_too_large", {
          field: "recordedMinutes",
        });
      }
    } else if ((input.reason ?? "").trim().length < 5) {
      return yield* ojtRecordsValidationError("reason_too_short", {
        field: "reason",
      });
    }

    const repository = yield* RecordsWorkflowRepository;

    const report = yield* inOjtRecordsTransaction(
      "save_report_decision",
      Effect.gen(function* decideWarTransaction() {
        const outcome = yield* repository.decideWar({
          actor: input.actor,
          decision: input.decision,
          reason: input.reason?.trim() ?? "",
          recordedMinutes:
            input.decision === "record"
              ? (input.recordedMinutes ?? null)
              : null,
          submissionId: input.submissionId,
        });

        yield* recordOjtAudits(outcome.auditEvents, "save_report_decision");
        yield* queueOjtStudentNotices(
          outcome.noticeEvents,
          "save_report_decision"
        );

        return outcome.report;
      })
    );

    if (input.decision === "record") {
      yield* reconcilePlacementCreditRelease({
        actor: input.actor,
        placementId: report.placementId,
      }).pipe(Effect.ignore);
    }

    return report;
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

export const reopenWar = Effect.fn("ojt-records.reopenWar")(
  function* reopenWar(input: {
    actor: Actor;
    reason: string;
    submissionId: string;
  }) {
    yield* authorize({
      action: "decide",
      actor: input.actor,
      resource: "weekly_report",
      targetId: input.submissionId,
      targetType: "war_submission",
    });

    if (input.reason.trim().length < 5) {
      return yield* ojtRecordsValidationError("reason_too_short", {
        field: "reason",
      });
    }

    const repository = yield* RecordsWorkflowRepository;

    return yield* inOjtRecordsTransaction(
      "save_report_decision",
      Effect.gen(function* reopenWarTransaction() {
        const outcome = yield* repository.reopenWar({
          actor: input.actor,
          reason: input.reason.trim(),
          submissionId: input.submissionId,
        });

        yield* recordOjtAudits(outcome.auditEvents, "save_report_decision");
        yield* queueOjtStudentNotices(
          outcome.noticeEvents,
          "save_report_decision"
        );

        return outcome.report;
      })
    );
  }
);

export const decideWarBatch = Effect.fn("ojt-records.decideWarBatch")(
  function* decideWarBatch(input: {
    actor: Actor;
    decision: "record" | "return";
    reason?: string | null;
    submissionIds: readonly string[];
  }) {
    const ids = [
      ...new Set(
        input.submissionIds.map((id) => id.trim()).filter((id) => id.length > 0)
      ),
    ];

    if (ids.length === 0) {
      return yield* ojtRecordsValidationError("war_days_required", {
        field: "submissionIds",
      });
    }

    const results = [];

    for (const submissionId of ids) {
      const result = yield* decideWar({
        actor: input.actor,
        decision: input.decision,
        reason: input.reason ?? null,
        submissionId,
      });

      results.push(result);
    }

    return results;
  }
);
