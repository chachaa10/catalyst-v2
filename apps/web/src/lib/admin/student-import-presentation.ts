import { formatStatus } from "./format.ts";
import { rosterChecks } from "./roster-checks.ts";
import type { RosterCheckRow } from "./roster-checks.ts";

export interface ImportTableColumn<Row> {
  align?: "right";
  fixed?: boolean;
  id: string;
  label: string;
  sortable?: boolean;
  value: (row: Row) => string | number;
}

export interface StudentImportForm {
  error?: string | undefined;
  rows?: readonly RosterCheckRow[] | undefined;
  saved?: boolean | undefined;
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
  cell: (row: RosterCheckRow, columnId: string) => ImportCell;
  columns: readonly ImportTableColumn<RosterCheckRow>[];
  countsLabel: string;
  failedLines: ImportFailedLine[];
  heading: string;
  rows: RosterCheckRow[];
  summary: string;
}

export const importRowKey = (row: RosterCheckRow) => String(row.line);

export const importColumns: readonly ImportTableColumn<RosterCheckRow>[] = [
  { id: "line", label: "Line", value: (row) => row.line },
  {
    id: "studentId",
    label: "Student ID",
    value: (row) => row.studentId || "Not set",
  },
  {
    id: "status",
    label: "Status",
    value: (row) => formatStatus(row.status),
  },
  {
    id: "errors",
    label: "Errors",
    value: (row) =>
      row.errors.length > 0 ? row.errors.join("; ") : "No errors",
  },
];

export const importCell = (row: RosterCheckRow, columnId: string) => {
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
    const view: StudentImportView | null = null;

    return view;
  }

  const rows = [...form.rows];
  const checks = rosterChecks(rows);

  const view: StudentImportView = {
    cell: importCell,
    columns: importColumns,
    countsLabel: `Created ${checks.created} · Updated ${checks.updated} · Failed ${checks.failed} · Valid ${checks.valid}`,
    failedLines: checks.failedRows.map((failed) => ({
      line: failed.line,
      text: `Line ${failed.line} · ${failed.studentId || "No student ID"}: ${failed.reason}`,
    })),
    heading: form.saved === true ? "Import saved" : "Import preview",
    rows,
    summary: checks.summary,
  };

  return view;
};
