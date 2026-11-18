import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { notFoundError } from "../../../shared/errors";
import { recordSensitiveRead } from "../../audit/audit.public";
import { authorize } from "../../identity/identity.public";
import type {
  ReportDefinition,
  ReportFilter,
  ReportSlug,
  ReportSummary,
} from "../domain/reports";
import {
  findReportDefinition,
  reportDefinitions,
  reportExportRowLimit,
  reportFileName,
} from "../domain/reports";
import { ReportingRepository } from "./ports/reporting-repository";

type ReportRow = Record<string, unknown>;

export type ReportResult =
  | {
      definition: ReportDefinition;
      kind: "summary";
      rowCount: number;
      rows: ReportRow[];
      updatedAt: string | null;
    }
  | {
      definition: ReportDefinition;
      kind: "table";
      rowCount: number;
      rows: ReportRow[];
      updatedAt: string | null;
    };

const guardRead = (input: {
  action: "export" | "read";
  actor: Actor;
  slug: string;
}) =>
  authorize({
    action: input.action,
    actor: input.actor,
    resource: "report",
    targetId: input.slug,
    targetType: "report",
  });

/** Read one report with the filter that the screen holds. */
export const readReport = Effect.fn("reporting.readReport")(
  function* readReport(input: {
    actor: Actor;
    filter: ReportFilter;
    slug: string;
  }) {
    yield* guardRead({ action: "read", actor: input.actor, slug: input.slug });
    const definition = findReportDefinition(input.slug);
    if (!definition) {
      return yield* Effect.fail(notFoundError("Report not found."));
    }
    const repository = yield* ReportingRepository;

    if (input.slug === "admin-global") {
      const global = yield* repository.readAdminGlobal(input.filter);
      const rows: ReportRow[] = [
        {
          label: "Completion rate (%)",
          section: "Summary",
          value: global.completionRate,
        },
        {
          label: "Open overrides",
          section: "Summary",
          value: global.openOverrides,
        },
        ...global.byProgram.map((row) => ({
          label: row.label,
          section: "Placements by program",
          value: row.value,
        })),
        ...global.byTerm.map((row) => ({
          label: row.label,
          section: "Placements by term",
          value: row.value,
        })),
        ...global.byCompanyStatus.map((row) => ({
          label: row.label,
          section: "Companies by status",
          value: row.value,
        })),
        ...global.byPlacementStatus.map((row) => ({
          label: row.label,
          section: "Placements by status",
          value: row.value,
        })),
      ];
      return {
        definition,
        kind: "summary" as const,
        rowCount: global.byPlacementStatus.reduce(
          (sum, row) => sum + row.value,
          0
        ),
        rows,
        updatedAt: global.updatedAt,
      };
    }

    let page: {
      rowCount: number;
      rows: readonly object[];
      updatedAt: string | null;
    };
    if (input.slug === "student-progress") {
      page = yield* repository.listStudentProgress(input.filter);
    } else if (input.slug === "company-engagement") {
      page = yield* repository.listCompanyEngagement(input.filter);
    } else if (input.slug === "adviser-workload") {
      page = yield* repository.listAdviserWorkload(input.filter);
    } else {
      page = yield* repository.listAccreditationCompliance(input.filter);
    }

    return {
      definition,
      kind: "table" as const,
      rowCount: page.rowCount,
      rows: page.rows.map((row) => Object.fromEntries(Object.entries(row))),
      updatedAt: page.updatedAt,
    };
  }
);

/** The hub reads the five reports with the row count and the last update. */
export const listReportSummaries = Effect.fn("reporting.listReportSummaries")(
  function* listReportSummaries(input: { actor: Actor; filter: ReportFilter }) {
    yield* guardRead({
      action: "read",
      actor: input.actor,
      slug: "hub",
    });
    const summaries: ReportSummary[] = [];
    for (const definition of reportDefinitions) {
      const result = yield* readReport({
        actor: input.actor,
        filter: input.filter,
        slug: definition.slug,
      });
      summaries.push({
        rowCount: result.rowCount,
        slug: definition.slug,
        title: definition.title,
        updatedAt: result.updatedAt,
      });
    }
    return summaries;
  }
);

const csvCell = (value: unknown, quoted: boolean): string => {
  const text = value === null || value === undefined ? "" : String(value);
  if (!quoted && !/[\n",]/u.test(text)) {
    return text;
  }
  return `"${text.replaceAll('"', '""')}"`;
};

const csvValue = (
  definition: ReportDefinition,
  columnKey: string,
  row: ReportRow
): string => {
  const column = definition.columns.find((item) => item.key === columnKey);
  const value = row[columnKey];
  if (value === null || value === undefined) {
    return "";
  }
  if (column?.format === "date" || column?.format === "datetime") {
    return String(value).slice(0, 10);
  }
  return String(value);
};

const toCsv = (definition: ReportDefinition, rows: ReportRow[]): string => {
  const head = definition.columns
    .map((column) => csvCell(column.label, false))
    .join(",");
  const lines = rows.map((row) =>
    definition.columns
      .map((column) =>
        csvCell(csvValue(definition, column.key, row), column.quoted === true)
      )
      .join(",")
  );
  return [head, ...lines].join("\n");
};

/**
 * Export the report with the current filter.
 * The cap is 50,000 rows. Above it the screen offers an emailed link.
 */
export const exportReport = Effect.fn("reporting.exportReport")(
  function* exportReport(input: {
    actor: Actor;
    filter: ReportFilter;
    now: Date;
    rowLimit?: number;
    slug: string;
  }) {
    yield* guardRead({
      action: "export",
      actor: input.actor,
      slug: input.slug,
    });
    yield* recordSensitiveRead({
      actor: input.actor,
      read: "report_export",
      targetId: input.slug,
      targetType: "report",
    });
    const result = yield* readReport(input);
    const cap = Math.min(
      Math.max(input.rowLimit ?? reportExportRowLimit, 1),
      reportExportRowLimit
    );
    const capped = result.rows.slice(0, cap);
    return {
      csv: toCsv(result.definition, capped),
      fileName: reportFileName(result.definition.slug as ReportSlug, input.now),
      rowCount: result.rowCount,
      truncated: result.rowCount > cap,
    };
  }
);
