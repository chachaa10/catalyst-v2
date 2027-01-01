import type { ImportRowStatus } from "@catalyst-v2/core/students";

export interface RosterCheckRow {
  errors: string[];
  line: number;
  status: ImportRowStatus;
  studentId: string;
}

interface RosterCheckFailure {
  line: number;
  reason: string;
  studentId: string;
}

export interface RosterChecks {
  created: number;

  duplicate: number;
  failed: number;
  failedRows: RosterCheckFailure[];
  rows: number;

  summary: string;
  updated: number;

  valid: number;
}

const countOf = (rows: RosterCheckRow[], status: RosterCheckRow["status"]) =>
  rows.filter((row) => row.status === status).length;

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

const summaryOf = (checks: Omit<RosterChecks, "summary">) => {
  if (checks.rows === 0) {
    return "No row read.";
  }

  return [
    `${plural(checks.rows, "row", "rows")} read.`,
    `${checks.valid} ready.`,
    `${checks.failed} failed.`,
    `${plural(checks.duplicate, "duplicate student ID", "duplicate student IDs")}.`,
  ].join(" ");
};

export const rosterChecks = (rows: RosterCheckRow[]) => {
  const created = countOf(rows, "created");
  const updated = countOf(rows, "updated");

  const failedRows: RosterCheckFailure[] = [];

  for (const row of rows) {
    if (row.status !== "failed") {
      continue;
    }

    const reason = row.errors[0]?.trim();

    failedRows.push({
      line: row.line,
      reason:
        reason !== undefined && reason !== "" ? reason : "No reason recorded.",
      studentId: row.studentId,
    });
  }

  const counts = {
    created,
    duplicate: countOf(rows, "skipped"),
    failed: failedRows.length,
    failedRows,
    rows: rows.length,
    updated,
    valid: created + updated,
  };

  const checks: RosterChecks = { ...counts, summary: summaryOf(counts) };

  return checks;
};
