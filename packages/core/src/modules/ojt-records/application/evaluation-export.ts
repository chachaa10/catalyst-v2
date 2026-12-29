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

const labels = {
  masterlist: [
    "Target (h:mm)",
    "Credited (h:mm)",
    "Remaining (h:mm)",
    "PEF score",
    "Placement status",
  ],
  pef: ["Eligibility", "Evaluation", "Score out of 100"],
  placements: ["Placement status"],
  requirements: ["Requirements"],
  hours: [
    "Rendered (h:mm)",
    "Verified (h:mm)",
    "Pending overtime (h:mm)",
    "Credited (h:mm)",
    "Remaining (h:mm)",
  ],
  war: ["Week starting", "WAR status"],
  overtime: ["Pending (h:mm)", "Authorized (h:mm)"],
  completion: ["Completion"],
  companies: ["Host total"],
  moa: ["Agreement", "From", "Until", "Coverage at start"],
};

type View = keyof typeof labels;

const kinds = Schema.Literals([
  "masterlist",
  "pef",
  "placements",
  "requirements",
  "hours",
  "war",
  "overtime",
  "completion",
  "companies",
  "moa",
]);

interface Facts {
  weeks: string[][];
  agreements: string[][];
  score: number | null;
  kind: string | null;
}

const completionStatuses = new Map([
  ["completed", "Completed"],
  ["active", "Ongoing"],
]);

const details = (
  kind: View,
  placement: WorkPlacementSummary & { requirementsComplete: boolean },
  credit: WorkCreditSummaryView,
  result: Facts
) => {
  const score = result.score === null ? "" : String(result.score);
  const status = placement.status.replaceAll("_", " ");

  switch (kind) {
    case "masterlist": {
      return [
        [
          hours(credit.targetMinutes),
          hours(credit.officialMinutes),
          hours(credit.remainingMinutes),
          score,
          status,
        ],
      ];
    }

    case "pef": {
      return [
        [
          credit.pefUnlocked ? "Eligible" : "Locked",
          stages.get(result.kind ?? "") ?? "Not started",
          score,
        ],
      ];
    }

    case "placements": {
      return [[status]];
    }

    case "requirements": {
      return [[placement.requirementsComplete ? "Complete" : "Missing"]];
    }

    case "hours": {
      return [
        [
          hours(credit.approvedRenderedMinutes),
          hours(credit.verifiedMinutes),
          hours(credit.pendingOvertimeMinutes),
          hours(credit.officialMinutes),
          hours(credit.remainingMinutes),
        ],
      ];
    }

    case "war": {
      return result.weeks.length ? result.weeks : [["", "No recorded weeks"]];
    }

    case "overtime": {
      return [
        [
          hours(credit.pendingOvertimeMinutes),
          hours(credit.authorizedOvertimeMinutes),
        ],
      ];
    }

    case "completion": {
      return [[completionStatuses.get(status) ?? status]];
    }

    case "companies": {
      return [[""]];
    }

    case "moa": {
      return result.agreements.length
        ? result.agreements
        : [["", "", "", "No agreement"]];
    }

    default: {
      return [];
    }
  }
};

const csvCell = (value: string) => {
  const safe = /^\s*[=+@-]/u.test(value) ? `'${value}` : value;

  return `"${safe.replaceAll('"', '""')}"`;
};

const render = async (rows: string[][], format: string) => {
  if (format === "xlsx") {
    return buildWorkbook(rows);
  }

  if (format === "csv") {
    return new TextEncoder().encode(
      rows.map((row) => row.map(csvCell).join(",")).join("\r\n")
    );
  }

  const { reportPdf } = await import("./report-pdf");

  return await reportPdf(rows);
};

const summarizeCompanies = (filtered: string[][]) => {
  const totals = new Map<string, number>();

  for (const row of filtered) {
    const host = row[2] ?? "";
    totals.set(host, (totals.get(host) ?? 0) + 1);
  }

  filtered.sort((left, right) => (left[2] ?? "").localeCompare(right[2] ?? ""));

  for (const row of filtered) {
    row[5] = String(totals.get(row[2] ?? ""));
  }
};

const collectRows = Effect.fn("ojt-records.collectRows")(function* collectRows(
  actor: Actor,
  kind: View
) {
  const repository = yield* WorkRecordsRepository;
  const rows: string[][] = [];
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

      const identity = [
        placement.studentName,
        result.section,
        placement.companyName,
        placement.programName,
        result.term,
      ];

      for (const values of details(kind, placement, credit, result)) {
        rows.push([...identity, ...values]);
      }
    }

    if (page.length < limit) {
      break;
    }
  }

  if (kind === "placements") {
    rows.push(...(yield* repository.unplacedStudents(actor.userId)));
  }

  if (rows.length > 1000) {
    return yield* ojtRecordsValidationError("export_too_large");
  }

  return rows;
});

const mime = (format: string) => {
  if (format === "pdf") {
    return "application/pdf";
  }

  return format === "csv"
    ? "text/csv; charset=utf-8"
    : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
};

export const exportEvaluationReport = Effect.fn(
  "ojt-records.exportEvaluationReport"
)(function* exportEvaluationReport(input: {
  actor: Actor;
  kind: string;
  format?: string;
  search?: string;
}) {
  const { actor, kind, format = "xlsx" } = input;

  if (
    actor.role !== "adviser" ||
    !Schema.is(kinds)(kind) ||
    !["xlsx", "csv", "pdf"].includes(format)
  ) {
    return yield* ojtRecordsForbiddenError("action_not_allowed");
  }

  yield* authorize({
    actor,
    resource: "report",
    action: "export",
    targetType: "evaluation_report",
  });

  const header = [
    "Student",
    "Section",
    "Company",
    "Program",
    "Term",
    ...labels[kind],
  ];

  const rows = yield* collectRows(actor, kind);
  const search = input.search?.trim().toLowerCase() ?? "";

  const filtered = rows.filter((row) =>
    row.some((cell) => cell.toLowerCase().includes(search))
  );

  if (!rows.length) {
    return yield* ojtRecordsForbiddenError("action_not_allowed");
  }

  if (kind === "companies") {
    summarizeCompanies(filtered);
  }

  const bytes = yield* Effect.tryPromise({
    try: async () => await render([header, ...filtered], format),
    catch: (cause) => ojtRecordsDatabaseError("read_work_records", cause),
  });

  yield* recordSensitiveRead({
    actor,
    read: "report_export",
    targetType: "evaluation_report",
    targetId: kind,
  });

  return {
    bytes,
    filename: `${kind}.${format}`,
    contentType: mime(format),
  };
});
