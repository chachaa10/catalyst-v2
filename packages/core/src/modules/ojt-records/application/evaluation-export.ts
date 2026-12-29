import { recordSensitiveRead } from "@core/modules/audit/audit.public";
import type { Actor } from "@core/shared/actor";
import { buildWorkbook } from "@core/shared/workbook";
import { Effect, Schema } from "effect";

import { authorizeOjtRecords as authorize } from "./ojt-records-authorize";
import {
  ojtRecordsValidationError,
  ojtRecordsForbiddenError,
  ojtRecordsDatabaseError,
} from "./ojt-records-errors";
import { WorkRecordsRepository } from "./ports/work-records-repository";
import type {
  WorkPlacementSummary,
  WorkCreditSummaryView,
} from "./work-records";
import { readAdviserWorkSummaries } from "./work-records";

const hours = (minutes: number | null) =>
  minutes === null
    ? ""
    : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;

const stages = new Map([
  ["sign", "Signed"],
  ["upload", "Awaiting review"],
  ["return", "Returned"],
  ["score", "Scored"],
]);

const kinds = Schema.Literals(["pef", "masterlist"]);

const reportRow = (
  kind: string,
  placement: WorkPlacementSummary,
  credit: WorkCreditSummaryView,
  result: { score: number | null; section: string; kind: string | null }
) => {
  const student = [
    placement.studentName,
    result.section,
    placement.companyName,
  ];

  const score = result.score === null ? "" : String(result.score);

  return kind === "pef"
    ? [
        ...student,
        credit.pefUnlocked ? "Eligible" : "Locked",
        stages.get(result.kind ?? "") ?? "Not started",
        score,
      ]
    : [
        ...student,
        hours(credit.targetMinutes),
        hours(credit.officialMinutes),
        hours(credit.remainingMinutes),
        score,
        placement.status.replaceAll("_", " "),
      ];
};

export const exportEvaluationReport = Effect.fn(
  "ojt-records.exportEvaluationReport"
)(function* exportEvaluationReport(input: { actor: Actor; kind: string }) {
  const { actor, kind } = input;

  if (actor.role !== "adviser" || !Schema.is(kinds)(kind)) {
    return yield* ojtRecordsForbiddenError("action_not_allowed");
  }

  const repository = yield* WorkRecordsRepository;
  yield* authorize({
    actor,
    resource: "report",
    action: "export",
    targetType: "evaluation_report",
  });
  const identity = ["Student", "Section", "Company"];

  const rows = [
    kind === "pef"
      ? [...identity, "Eligibility", "Evaluation", "Score out of 100"]
      : [
          ...identity,
          "Target (h:mm)",
          "Credited (h:mm)",
          "Remaining (h:mm)",
          "PEF score",
          "Placement status",
        ],
  ];

  const limit = 100;

  for (let offset = 0; ; offset += limit) {
    const page = yield* readAdviserWorkSummaries({ actor, offset, limit });

    if (offset + page.length > 1000) {
      return yield* ojtRecordsValidationError("export_too_large");
    }

    const results = yield* repository.evaluationRows(
      actor.userId,
      page.map((row) => row.placement.slug)
    );

    const bySlug = new Map(results.map((row) => [row.slug, row]));

    for (const { placement, credit } of page) {
      const result = bySlug.get(placement.slug);

      if (!result) {
        return yield* ojtRecordsForbiddenError("action_not_allowed");
      }

      rows.push(reportRow(kind, placement, credit, result));
    }

    if (page.length < limit) {
      break;
    }
  }

  if (rows.length === 1) {
    return yield* ojtRecordsForbiddenError("action_not_allowed");
  }

  yield* recordSensitiveRead({
    actor,
    read: "report_export",
    targetType: "evaluation_report",
    targetId: kind,
  });

  const bytes = yield* Effect.try({
    try: () => buildWorkbook(rows),
    catch: (cause) => ojtRecordsDatabaseError("read_work_records", cause),
  });

  return { bytes, filename: `${kind}.xlsx` };
});
