/**
 * The roster checks on the Admin import screen, for ticket #41.
 * The checks read the row results that the import returns, so the same model
 * serves the preview before the commit and the counts after it.
 * A failed row keeps its reason, and a repeated student ID counts apart.
 */

/** The row fields that the checks read. `ImportRowResult` fits this shape. */
export interface RosterCheckRow {
  errors: string[];
  line: number;
  status: "created" | "failed" | "skipped" | "updated";
  studentId: string;
}

export interface RosterCheckFailure {
  line: number;
  reason: string;
  studentId: string;
}

export interface RosterChecks {
  created: number;
  /** A repeated student ID inside one file. */
  duplicate: number;
  failed: number;
  failedRows: RosterCheckFailure[];
  rows: number;
  /** One line for the screen and the live region. */
  summary: string;
  updated: number;
  /** The rows that the commit can write. */
  valid: number;
}

const countOf = (rows: RosterCheckRow[], status: RosterCheckRow["status"]) =>
  rows.filter((row) => row.status === status).length;

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

const summaryOf = (checks: Omit<RosterChecks, "summary">): string => {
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

/**
 * Count the row results of the roster import.
 * The commit writes the created and updated rows. The failed and skipped rows
 * stay on the screen with their reasons.
 */
export const rosterChecks = (rows: RosterCheckRow[]): RosterChecks => {
  const created = countOf(rows, "created");
  const updated = countOf(rows, "updated");
  const failedRows = rows
    .filter((row) => row.status === "failed")
    .map((row) => ({
      line: row.line,
      reason: row.errors[0]?.trim() || "No reason recorded.",
      studentId: row.studentId,
    }));
  const counts = {
    created,
    duplicate: countOf(rows, "skipped"),
    failed: failedRows.length,
    failedRows,
    rows: rows.length,
    updated,
    valid: created + updated,
  };
  return { ...counts, summary: summaryOf(counts) };
};
