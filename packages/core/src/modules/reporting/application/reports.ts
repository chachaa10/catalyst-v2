import { recordSensitiveRead } from "@core/modules/audit/audit.public";
import type {
  ReportDefinition,
  ReportFilter,
  ReportSummary,
} from "@core/modules/reporting/domain/reports";
import {
  findReportDefinition,
  reportDefinitions,
  reportExportRowLimit,
  reportFileName,
} from "@core/modules/reporting/domain/reports";
import type { Actor } from "@core/shared/actor";
import { Effect, Schema } from "effect";

import type {
  AccreditationComplianceRow,
  AdviserWorkloadRow,
  CompanyEngagementRow,
  StudentProgressRow,
} from "./ports/reporting-repository";
import { ReportingRepository } from "./ports/reporting-repository";
import {
  reportingDatabaseError,
  reportingForbiddenError,
  reportingNotFoundError,
} from "./reporting-errors";
import { authorizeReporting } from "./transaction";

interface ReportRow {
  readonly [key: string]: string | number | null;
}

type ReportTableRow =
  | AccreditationComplianceRow
  | AdviserWorkloadRow
  | CompanyEngagementRow
  | StudentProgressRow;

interface ReportTablePage {
  rowCount: number;
  rows: ReportTableRow[];
  updatedAt: string | null;
}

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

const reportSlugsByRole: Record<Actor["role"], readonly string[]> = {
  admin: ["admin-global"],
  adviser: ["student-progress", "adviser-workload"],
  auditor: [],
  company_representative: ["company-engagement"],
  student: [],
};

const allowedSlugsFor = (actor: Actor) => reportSlugsByRole[actor.role];

const scopedReportFilter = (
  actor: Actor,
  filter: ReportFilter,
  slug: string
) => {
  if (!allowedSlugsFor(actor).includes(slug)) {
    return null;
  }

  if (actor.role === "company_representative") {
    if (
      actor.scopeType !== "company" ||
      actor.scopeId === null ||
      actor.scopeId === ""
    ) {
      return null;
    }

    return {
      ...filter,
      companyId: actor.scopeId,
      internalOnly: true,
    } satisfies ReportFilter;
  }

  if (actor.role === "adviser") {
    return {
      ...filter,
      adviserId: actor.userId,
    } satisfies ReportFilter;
  }

  return filter;
};

const guardRead = (input: {
  action: "export" | "read";
  actor: Actor;
  slug: string;
}) => {
  const allowed =
    input.slug === "hub"
      ? allowedSlugsFor(input.actor).length > 0
      : allowedSlugsFor(input.actor).includes(input.slug);

  if (!allowed) {
    return Effect.fail(reportingForbiddenError("action_not_allowed"));
  }

  return input.action === "export" && input.actor.role !== "adviser"
    ? Effect.fail(reportingForbiddenError("action_not_allowed"))
    : authorizeReporting({
        action: input.action,
        actor: input.actor,
        resource: "report",
        targetId: input.slug,
        targetType: "report",
      });
};

export const readReport = Effect.fn("reporting.readReport")(
  function* readReport(input: {
    actor: Actor;
    filter: ReportFilter;
    slug: string;
  }) {
    yield* guardRead({ action: "read", actor: input.actor, slug: input.slug });
    const definition = findReportDefinition(input.slug);

    if (!definition) {
      return yield* reportingNotFoundError("report_not_found");
    }

    const filter = scopedReportFilter(input.actor, input.filter, input.slug);

    if (filter === null) {
      return yield* reportingForbiddenError("action_not_allowed");
    }

    const repository = yield* ReportingRepository;

    if (input.slug === "admin-global") {
      const global = yield* repository.readAdminGlobal(filter);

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

    let page: ReportTablePage;

    if (input.slug === "student-progress") {
      page = yield* repository.listStudentProgress(filter);
    } else if (input.slug === "company-engagement") {
      page = yield* repository.listCompanyEngagement(filter);
    } else if (input.slug === "adviser-workload") {
      page = yield* repository.listAdviserWorkload(filter);
    } else {
      page = yield* repository.listAccreditationCompliance(filter);
    }

    return {
      definition,
      kind: "table" as const,
      rowCount: page.rowCount,
      rows: page.rows.map((row) => ({ ...row })),
      updatedAt: page.updatedAt,
    };
  }
);

export const listReportSummaries = Effect.fn("reporting.listReportSummaries")(
  function* listReportSummaries(input: { actor: Actor; filter: ReportFilter }) {
    yield* guardRead({
      action: "read",
      actor: input.actor,
      slug: "hub",
    });
    const summaries: ReportSummary[] = [];

    const allowedSlugs = allowedSlugsFor(input.actor);

    const definitions = reportDefinitions.filter((definition) =>
      allowedSlugs.includes(definition.slug)
    );

    for (const definition of definitions) {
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

interface ReportCellRecord {
  readonly [key: string]: ReportCell;
}

type ReportCell =
  | bigint
  | boolean
  | Date
  | number
  | ReportCellRecord
  | string
  | null
  | undefined;

const cellText = (value: ReportCell) => {
  if (
    Schema.is(Schema.String)(value) ||
    Schema.is(Schema.Finite)(value) ||
    Schema.is(Schema.BigInt)(value) ||
    Schema.is(Schema.Boolean)(value) ||
    value instanceof Date
  ) {
    return String(value);
  }

  if (value === null || value === undefined) {
    return "";
  }

  return JSON.stringify(value) ?? "";
};

const csvCell = (value: string, quoted: boolean) => {
  const raw = cellText(value);
  const text = /^[\t\r]|^\s*[=+@-]/u.test(raw) ? `'${raw}` : raw;

  if (!quoted && !/[\n",]/u.test(text)) {
    return text;
  }

  return `"${text.replaceAll('"', '""')}"`;
};

const csvValue = (
  definition: ReportDefinition,
  columnKey: string,
  row: ReportRow
) => {
  const column = definition.columns.find((item) => item.key === columnKey);
  const value = row[columnKey];

  if (value === null || value === undefined) {
    return "";
  }

  if (column?.format === "date" || column?.format === "datetime") {
    return cellText(value).slice(0, 10);
  }

  return cellText(value);
};

const toCsv = (definition: ReportDefinition, rows: ReportRow[]) => {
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
    }).pipe(
      Effect.mapError((cause) =>
        reportingDatabaseError("record_sensitive_read", cause)
      )
    );
    const result = yield* readReport(input);

    const cap = Math.min(
      Math.max(input.rowLimit ?? reportExportRowLimit, 1),
      reportExportRowLimit
    );

    const capped = result.rows.slice(0, cap);

    return {
      csv: toCsv(result.definition, capped),
      fileName: reportFileName(result.definition.slug, input.now),
      rowCount: result.rowCount,
      truncated: result.rowCount > cap,
    };
  }
);
