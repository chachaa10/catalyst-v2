import { describe, expect, it } from "vite-plus/test";

import { formatStatus } from "@/lib/admin/format";
import type { RosterCheckRow } from "@/lib/admin/roster-checks";
import {
  importCell,
  importColumns,
  importRowKey,
  studentImportView,
} from "@/lib/admin/student-import-presentation";

const createdRow: RosterCheckRow = {
  errors: [],
  line: 2,
  status: "created",
  studentId: "2024-0001",
};

const updatedRow: RosterCheckRow = {
  errors: [],
  line: 3,
  status: "updated",
  studentId: "",
};

const failedRow: RosterCheckRow = {
  errors: ["Missing email", "Missing surname"],
  line: 4,
  status: "failed",
  studentId: "2024-0003",
};

const rows: RosterCheckRow[] = [createdRow, updatedRow, failedRow];

describe("the student import table", () => {
  it("defines the import columns in order with formatted values", () => {
    expect(
      importColumns.map((column) => ({
        id: column.id,
        label: column.label,
        value: column.value(failedRow),
      }))
    ).toStrictEqual([
      { id: "line", label: "Line", value: 4 },
      { id: "studentId", label: "Student ID", value: "2024-0003" },
      { id: "status", label: "Status", value: formatStatus("failed") },
      {
        id: "errors",
        label: "Errors",
        value: "Missing email; Missing surname",
      },
    ]);
    expect(importColumns.map((column) => column.value(updatedRow))[1]).toBe(
      "Not set"
    );
    expect(importColumns.map((column) => column.value(createdRow))[3]).toBe(
      "No errors"
    );
  });

  it("maps each import cell to its display model", () => {
    expect([
      importCell(failedRow, "line"),
      importCell(failedRow, "studentId"),
      importCell(failedRow, "status"),
      importCell(failedRow, "errors"),
      importCell(updatedRow, "studentId"),
      importCell(createdRow, "errors"),
    ]).toStrictEqual([
      { kind: "numeric", text: "4" },
      { kind: "primary", text: "2024-0003" },
      { kind: "status", label: formatStatus("failed") },
      { kind: "text", text: "Missing email; Missing surname" },
      { kind: "primary", text: "Not set" },
      { kind: "text", text: "No errors" },
    ]);
  });

  it("builds the row key from the line", () => {
    expect(importRowKey(failedRow)).toBe("4");
  });
});

describe("the student import view", () => {
  it("returns no view without form rows", () => {
    expect(studentImportView(null)).toBeNull();
    expect(studentImportView({ error: undefined })).toBeNull();
  });

  it("builds the preview heading, summary, counts, and failed lines", () => {
    const view = studentImportView({
      error: undefined,
      rows,
      saved: false,
    });

    expect(view).not.toBeNull();
    expect({
      countsLabel: view?.countsLabel,
      failedLines: view?.failedLines,
      heading: view?.heading,
      rows: view?.rows.map((row) => row.line),
      summary: view?.summary,
    }).toStrictEqual({
      countsLabel: "Created 1 · Updated 1 · Failed 1 · Valid 2",
      failedLines: [{ line: 4, text: "Line 4 · 2024-0003: Missing email" }],
      heading: "Import preview",
      rows: [2, 3, 4],
      summary: "3 rows read. 2 ready. 1 failed. 0 duplicate student IDs.",
    });
  });

  it("uses the saved heading and names a missing student id on a failed line", () => {
    const view = studentImportView({
      error: undefined,
      rows: [
        {
          errors: [],
          line: 2,
          status: "failed",
          studentId: "",
        },
      ],
      saved: true,
    });

    expect({
      failedLines: view?.failedLines,
      heading: view?.heading,
    }).toStrictEqual({
      failedLines: [
        { line: 2, text: "Line 2 · No student ID: No reason recorded." },
      ],
      heading: "Import saved",
    });
  });
});
