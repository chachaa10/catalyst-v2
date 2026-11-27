/**
 * The roster checks on the Admin import screen. The ticket is #41.
 * The checks run before the commit and stay after it, so an Admin can correct
 * the roster and still read every failed row with its reason.
 */
import { describe, expect, it } from "vitest";

import { rosterChecks } from "../src/lib/admin/roster-checks";
import type { RosterCheckRow } from "../src/lib/admin/roster-checks";

/** Synthetic rows. They name no real student. */
const rowOf = (
  status: RosterCheckRow["status"],
  line: number,
  errors: string[] = []
): RosterCheckRow => ({
  errors,
  line,
  status,
  studentId: `202600${line}`,
});

describe("the roster checks", () => {
  it("counts the ready rows apart from the failed rows", () => {
    const checks = rosterChecks([
      rowOf("created", 2),
      rowOf("updated", 3),
      rowOf("failed", 4, ["The program is not known."]),
    ]);

    expect(checks.rows).toBe(3);
    expect(checks.valid).toBe(2);
    expect(checks.created).toBe(1);
    expect(checks.updated).toBe(1);
    expect(checks.failed).toBe(1);
  });

  it("keeps every failed row with its first reason", () => {
    const checks = rosterChecks([
      rowOf("failed", 5, [
        "The program is not known.",
        "The section course is not open.",
      ]),
    ]);

    expect(checks.failedRows).toEqual([
      { line: 5, reason: "The program is not known.", studentId: "2026005" },
    ]);
  });

  it("names a failed row that holds no reason", () => {
    const checks = rosterChecks([rowOf("failed", 6)]);

    expect(checks.failedRows[0]?.reason).toBe("No reason recorded.");
  });

  it("counts a repeated student ID as a duplicate, not as a failure", () => {
    const checks = rosterChecks([
      rowOf("created", 2),
      rowOf("skipped", 3, ["This student ID appears twice in the file."]),
    ]);

    expect(checks.duplicate).toBe(1);
    expect(checks.failed).toBe(0);
    expect(checks.valid).toBe(1);
  });

  it("reports one exact summary line for the screen", () => {
    const checks = rosterChecks([
      rowOf("created", 2),
      rowOf("failed", 3, ["The program is not known."]),
      rowOf("skipped", 4, ["This student ID appears twice in the file."]),
    ]);

    expect(checks.summary).toBe(
      "3 rows read. 1 ready. 1 failed. 1 duplicate student ID."
    );
  });

  it("reports no summary for an empty file", () => {
    const checks = rosterChecks([]);

    expect(checks.rows).toBe(0);
    expect(checks.summary).toBe("No row read.");
  });
});
