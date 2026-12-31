import { describe, expect, it } from "vite-plus/test";

import { formatStatus } from "@/lib/features/admin/format";
import {
  formatClassification,
  importCell,
  importColumns,
  importRowKey,
  studentImportView,
} from "@/lib/features/admin/student-import-presentation";
import type { StudentImportRow } from "@/lib/features/admin/student-import-presentation";

const createdRow: StudentImportRow = {
  classification: "new",
  errors: [],
  line: 2,
  status: "created",
  studentId: "2024-0001",
};

const updatedRow: StudentImportRow = {
  classification: "returning",
  errors: [],
  line: 3,
  status: "updated",
  studentId: "",
};

const failedRow: StudentImportRow = {
  classification: "invalid",
  errors: ["Missing email", "Missing surname"],
  line: 4,
  status: "failed",
  studentId: "2024-0003",
};

const rows: StudentImportRow[] = [createdRow, updatedRow, failedRow];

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
      { id: "classification", label: "Classification", value: "Invalid" },
      { id: "status", label: "Status", value: formatStatus("failed") },
      {
        id: "errors",
        label: "Reasons",
        value: "Missing email; Missing surname",
      },
    ]);
    expect(importColumns.map((column) => column.value(updatedRow))[1]).toBe(
      "Not set"
    );
    expect(importColumns.map((column) => column.value(createdRow))[4]).toBe(
      "No errors"
    );
  });

  it("maps each import cell to its display model", () => {
    expect([
      importCell(failedRow, "line"),
      importCell(failedRow, "studentId"),
      importCell(failedRow, "classification"),
      importCell(failedRow, "status"),
      importCell(failedRow, "errors"),
      importCell(updatedRow, "studentId"),
      importCell(createdRow, "errors"),
    ]).toStrictEqual([
      { kind: "numeric", text: "4" },
      { kind: "primary", text: "2024-0003" },
      { kind: "status", label: "Invalid" },
      { kind: "status", label: formatStatus("failed") },
      { kind: "text", text: "Missing email; Missing surname" },
      { kind: "primary", text: "Not set" },
      { kind: "text", text: "No errors" },
    ]);
  });

  it("maps every classification to a humanized label", () => {
    const classifications: NonNullable<StudentImportRow["classification"]>[] = [
      "new",
      "returning",
      "invalid",
      "duplicate",
      "missing_section",
    ];

    expect(classifications.map(formatClassification)).toStrictEqual([
      "New",
      "Returning",
      "Invalid",
      "Duplicate",
      "Missing section",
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

  it("builds the preview heading, classification counts, and failed lines", () => {
    const view = studentImportView({
      classifications: {
        duplicate: 0,
        invalid: 1,
        missing_section: 0,
        new: 1,
        returning: 1,
      },
      gateReason: null,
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
      countsLabel:
        "New 1 · Returning 1 · Missing section 0 · Invalid 1 · Duplicate 0 · 3 rows read. 2 ready. 1 failed. 0 duplicate student IDs.",
      failedLines: [{ line: 4, text: "Line 4 · 2024-0003: Missing email" }],
      heading: "Import preview",
      rows: [2, 3, 4],
      summary: "3 rows read. 2 ready. 1 failed. 0 duplicate student IDs.",
    });
  });

  it("shows a rejected batch gate reason and names a missing student id", () => {
    const view = studentImportView({
      classifications: {
        duplicate: 0,
        invalid: 1,
        missing_section: 0,
        new: 0,
        returning: 0,
      },
      gateReason: "Correct every invalid or duplicate row before saving.",
      rows: [
        {
          classification: "invalid",
          errors: [],
          line: 2,
          status: "failed",
          studentId: "",
        },
      ],
      saved: false,
    });

    expect({
      failedLines: view?.failedLines,
      heading: view?.heading,
      summary: view?.summary,
    }).toStrictEqual({
      failedLines: [
        { line: 2, text: "Line 2 · No student ID: No reason recorded." },
      ],
      heading: "Import rejected",
      summary: "Correct every invalid or duplicate row before saving.",
    });
  });

  it("uses the saved heading after a confirmed commit", () => {
    const view = studentImportView({
      classifications: {
        duplicate: 0,
        invalid: 0,
        missing_section: 1,
        new: 0,
        returning: 0,
      },
      gateReason: null,
      newSections: ["BSIS4B"],
      rows: [
        {
          classification: "missing_section",
          errors: ["Section BSIS4B will be created."],
          line: 2,
          newSectionName: "BSIS4B",
          status: "created",
          studentId: "20240001",
        },
      ],
      saved: true,
    });

    expect(view?.heading).toBe("Import saved");
    expect(view?.newSections).toStrictEqual(["BSIS4B"]);
    expect(view?.summary).toContain("Saved 1 rows.");
  });
});
