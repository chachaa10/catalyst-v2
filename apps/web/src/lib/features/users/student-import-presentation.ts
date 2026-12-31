import type { ImportRowClassification } from "@catalyst-v2/core/students";

import { formatStatus } from "#lib/features/admin/format.ts";
import type { TableColumn } from "#lib/features/admin/presentation-types.ts";

import { rosterChecks } from "./roster-checks.ts";
import type { RosterCheckRow } from "./roster-checks.ts";

export type ImportTableColumn<Row> = TableColumn<Row>;

export interface StudentImportRow extends RosterCheckRow {
  classification?: ImportRowClassification | undefined;
  newSectionName?: string | undefined;
}

export interface StudentImportForm {
  classifications?: Record<ImportRowClassification, number> | undefined;
  error?: string | undefined;
  gateReason?: string | null | undefined;
  newSections?: readonly string[] | undefined;
  previewDigest?: string | undefined;
  requiresSectionConfirmation?: boolean | undefined;
  rows?: readonly StudentImportRow[] | undefined;
  saved?: boolean | undefined;
  termCode?: string | undefined;
}

export interface ImportFailedLine {
  line: number;
  text: string;
}

export type ImportCell =
  | { kind: "numeric"; text: string }
  | { kind: "primary"; text: string }
  | { kind: "status"; label: string }
  | { kind: "text"; text: string };

export interface StudentImportView {
  cell: (row: StudentImportRow, columnId: string) => ImportCell;
  classifications: Record<ImportRowClassification, number>;
  columns: readonly ImportTableColumn<StudentImportRow>[];
  countsLabel: string;
  failedLines: ImportFailedLine[];
  gateReason: string | null;
  heading: string;
  newSections: string[];
  requiresSectionConfirmation: boolean;
  rows: StudentImportRow[];
  summary: string;
}

export const importRowKey = (row: StudentImportRow) => String(row.line);

const classificationLabels: Record<ImportRowClassification, string> = {
  duplicate: "Duplicate",
  invalid: "Invalid",
  missing_section: "Missing section",
  new: "New",
  returning: "Returning",
};

export const formatClassification = (
  classification: ImportRowClassification | undefined
) => {
  if (classification === undefined) {
    return "Not classified";
  }

  return classificationLabels[classification] ?? formatStatus(classification);
};

export const emptyClassifications = () =>
  ({
    duplicate: 0,
    invalid: 0,
    missing_section: 0,
    new: 0,
    returning: 0,
  }) satisfies Record<ImportRowClassification, number>;

export const importColumns: readonly ImportTableColumn<StudentImportRow>[] = [
  { id: "line", label: "Line", value: (row) => row.line },
  {
    id: "studentId",
    label: "Student ID",
    value: (row) => row.studentId || "Not set",
  },
  {
    id: "classification",
    label: "Classification",
    value: (row) => formatClassification(row.classification),
  },
  {
    id: "status",
    label: "Status",
    value: (row) => formatStatus(row.status),
  },
  {
    id: "errors",
    label: "Reasons",
    value: (row) =>
      row.errors.length > 0 ? row.errors.join("; ") : "No errors",
  },
];

export const importCell = (row: StudentImportRow, columnId: string) => {
  switch (columnId) {
    case "line": {
      return { kind: "numeric", text: String(row.line) } satisfies ImportCell;
    }

    case "studentId": {
      return {
        kind: "primary",
        text: row.studentId || "Not set",
      } satisfies ImportCell;
    }

    case "classification": {
      return {
        kind: "status",
        label: formatClassification(row.classification),
      } satisfies ImportCell;
    }

    case "status": {
      return {
        kind: "status",
        label: formatStatus(row.status),
      } satisfies ImportCell;
    }

    case "errors": {
      return {
        kind: "text",
        text: row.errors.length > 0 ? row.errors.join("; ") : "No errors",
      } satisfies ImportCell;
    }

    default: {
      return { kind: "text", text: "" } satisfies ImportCell;
    }
  }
};

export const studentImportView = (
  form: StudentImportForm | null | undefined
) => {
  if (!form?.rows) {
    return null;
  }

  const rows = [...form.rows];
  const checks = rosterChecks(rows);
  const classifications = form.classifications ?? emptyClassifications();
  const gateReason = form.gateReason ?? null;
  const newSections = [...(form.newSections ?? [])];
  const rejected = gateReason !== null;

  const savedCount =
    classifications.new +
    classifications.returning +
    classifications.missing_section;

  const classificationsLabel = (
    [
      ["New", classifications.new],
      ["Returning", classifications.returning],
      ["Missing section", classifications.missing_section],
      ["Invalid", classifications.invalid],
      ["Duplicate", classifications.duplicate],
    ] as const
  )
    .map(([label, count]) => `${label} ${count}`)
    .join(" · ");

  let heading = "Import preview";

  if (rejected) {
    heading = "Import rejected";
  } else if (form.saved === true) {
    heading = "Import saved";
  }

  let { summary } = checks;

  if (rejected) {
    summary = gateReason;
  } else if (form.saved === true && form.classifications !== undefined) {
    summary = `Saved ${savedCount} rows. ${checks.summary}`;
  }

  const countsLabel =
    form.classifications === undefined
      ? `Created ${checks.created} · Updated ${checks.updated} · Failed ${checks.failed} · Valid ${checks.valid}`
      : `${classificationsLabel} · ${checks.summary}`;

  return {
    cell: importCell,
    classifications,
    columns: importColumns,
    countsLabel,
    failedLines: checks.failedRows.map((failed) => ({
      line: failed.line,
      text: `Line ${failed.line} · ${failed.studentId || "No student ID"}: ${failed.reason}`,
    })),
    gateReason,
    heading,
    newSections,
    requiresSectionConfirmation: form.requiresSectionConfirmation === true,
    rows,
    summary,
  } satisfies StudentImportView;
};
