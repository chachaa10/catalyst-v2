import {
  warDayProblemReasons,
  warWeekMaxMinutes,
  weekMinutes,
} from "@core/modules/ojt-records/domain/records-workflow";
import type { WarDayInput } from "@core/modules/ojt-records/domain/records-workflow";
import { dateOnlyToUtc } from "@core/modules/ojt-records/domain/time-calendar";
import {
  normalizeWarWeek,
  warWeekEnd as domainWarWeekEnd,
} from "@core/modules/ojt-records/domain/war-report";
import type { Actor } from "@core/shared/actor";
import { Effect, Result } from "effect";

import { queueOjtStudentNotices, recordOjtAudits } from "./ojt-event-recording";
import { authorizeOjtRecords as authorize } from "./ojt-records-authorize";
import {
  ojtRecordsForbiddenError,
  ojtRecordsValidationError,
} from "./ojt-records-errors";
import type { OjtRecordsError } from "./ojt-records-errors";
import { RecordsWorkflowRepository } from "./ports/records-workflow-repository";
import { inOjtRecordsTransaction } from "./transaction";
import { reconcilePlacementCreditRelease } from "./work-records";

const printedTotalMismatchReason =
  "The printed total does not match the recorded structured minutes.";

const weekStartOf = (value: string) => {
  const normalized = normalizeWarWeek(value);

  return normalized === null ? null : dateOnlyToUtc(normalized);
};

const trimmedOrNull = (value: string | null | undefined) => {
  if (value === null || value === undefined) {
    return null;
  }

  const text = value.trim();

  return text.length > 0 ? text : null;
};

const recordedMinutesProblem = (value: number | null | undefined) => {
  if (value === undefined || value === null) {
    return null;
  }

  if (!Number.isInteger(value) || value < 0) {
    return "signed_minutes_required" as const;
  }

  if (value > warWeekMaxMinutes) {
    return "signed_minutes_too_large" as const;
  }

  return null;
};

const isPrintedTotalMismatch = (failure: OjtRecordsError) =>
  failure._tag === "OjtRecordsConflictError" &&
  failure.reason === "war_printed_total_mismatch";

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

    if (!/^[0-9a-f]{64}$/u.test(hash)) {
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
      const minutesProblem = recordedMinutesProblem(input.recordedMinutes);

      if (minutesProblem !== null) {
        return yield* ojtRecordsValidationError(minutesProblem, {
          field: "recordedMinutes",
        });
      }
    } else if ((input.reason ?? "").trim().length < 5) {
      return yield* ojtRecordsValidationError("reason_too_short", {
        field: "reason",
      });
    }

    const repository = yield* RecordsWorkflowRepository;

    return yield* inOjtRecordsTransaction(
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

        if (input.decision === "record") {
          yield* reconcilePlacementCreditRelease({
            actor: input.actor,
            placementId: outcome.report.placementId,
          });
        }

        return outcome.report;
      })
    );
  }
);

export const listWarQueue = Effect.fn("ojt-records.listWarQueue")(
  function* listWarQueue(input: {
    actor: Actor;
    limit?: number;
    offset?: number;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "weekly_report",
      targetType: "war_submission",
    });

    if (input.actor.role !== "adviser" && input.actor.role !== "student") {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    const repository = yield* RecordsWorkflowRepository;

    return yield* repository.listWarQueue({
      actor: input.actor,
      ...(input.limit === undefined ? undefined : { limit: input.limit }),
      ...(input.offset === undefined ? undefined : { offset: input.offset }),
    });
  }
);

export const warWeekEnd = (weekStart: string) =>
  dateOnlyToUtc(
    domainWarWeekEnd(
      normalizeWarWeek(weekStart) ??
        normalizeWarWeek(weekStart.slice(0, 10)) ??
        weekStart.slice(0, 10)
    )
  ).toISOString();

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
        const placementId = yield* repository.warPlacementSlug(
          input.submissionId
        );

        if (placementId !== null) {
          yield* reconcilePlacementCreditRelease({
            actor: input.actor,
            placementId,
          });
        }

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
    recordedMinutes?: Readonly<Record<string, number | null | undefined>>;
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

    if (input.decision === "return" && (input.reason ?? "").trim().length < 5) {
      return yield* ojtRecordsValidationError("reason_too_short", {
        field: "reason",
      });
    }

    if (input.decision === "record") {
      for (const submissionId of ids) {
        const problem = recordedMinutesProblem(
          input.recordedMinutes?.[submissionId]
        );

        if (problem !== null) {
          return yield* ojtRecordsValidationError(problem, {
            field: "recordedMinutes",
          });
        }
      }
    }

    return yield* inOjtRecordsTransaction(
      "save_report_decision",
      Effect.gen(function* decideWarBatchTransaction() {
        const reports = [];

        for (const submissionId of ids) {
          const recordedMinutes = input.recordedMinutes?.[submissionId] ?? null;

          const outcome = yield* Effect.result(
            decideWar({
              actor: input.actor,
              decision: input.decision,
              reason: input.reason ?? null,
              recordedMinutes,
              submissionId,
            })
          );

          if (Result.isSuccess(outcome)) {
            reports.push(outcome.success);
            continue;
          }

          if (
            input.decision === "record" &&
            isPrintedTotalMismatch(outcome.failure)
          ) {
            const returned = yield* decideWar({
              actor: input.actor,
              decision: "return",
              reason: printedTotalMismatchReason,
              recordedMinutes: null,
              submissionId,
            });

            reports.push(returned);
            continue;
          }

          return yield* outcome.failure;
        }

        return reports;
      })
    );
  }
);
