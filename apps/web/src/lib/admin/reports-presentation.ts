import type {
  OjtAggregate,
  OjtProgramRow,
  OjtStatusTotals,
  OjtTermRow,
  ReportDefinition,
  ReportSummary,
} from "@catalyst-v2/core/reporting";
import Activity01Icon from "@hugeicons/core-free-icons/Activity01Icon";
import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
import CircleCheckIcon from "@hugeicons/core-free-icons/CircleCheckIcon";
import Flag01Icon from "@hugeicons/core-free-icons/Flag01Icon";
import type { IconSvgElement } from "@hugeicons/svelte";

import { formatCount, formatDate, formatDateTime } from "./format.ts";

export interface ReportTableColumn<Row> {
  align?: "right";
  id: string;
  label: string;
  value: (row: Row) => string | number;
}

export interface ReportFilterOption {
  label: string;
  value: string;
}

export interface ReportFilterValues {
  program: string;
  status: string;
  term: string;
}

export interface ReportFilterOptions {
  programOptions: ReportFilterOption[];
  statusOptions: readonly ReportFilterOption[];
  termOptions: ReportFilterOption[];
}

const statusOptions: readonly ReportFilterOption[] = [
  { label: "All statuses", value: "" },
  { label: "Active", value: "active" },
  { label: "Completed", value: "completed" },
  { label: "Ended", value: "ended" },
];

export const reportFilterOptions = (input: {
  programs: readonly ReportFilterOption[];
  terms: readonly ReportFilterOption[];
}) => {
  const options: ReportFilterOptions = {
    programOptions: [{ label: "All programs", value: "" }, ...input.programs],
    statusOptions,
    termOptions: [{ label: "All terms", value: "" }, ...input.terms],
  };

  return options;
};

export const reportFilterValues = (input: ReportFilterValues) => {
  const values: ReportFilterValues = {
    program: input.program,
    status: input.status,
    term: input.term,
  };

  return values;
};

export const syncReportFilterValues = (
  current: ReportFilterValues,
  next: ReportFilterValues
) =>
  current.program === next.program &&
  current.status === next.status &&
  current.term === next.term
    ? current
    : { ...next };

export interface ReportDetailFilterFields {
  adviser: string;
  company: string;
  company_manager: string;
  from: string;
  program: string;
  sectionCourse: string;
  status: string;
  term: string;
  to: string;
}

export const hasReportListFilters = (filter: ReportFilterValues) =>
  Boolean(filter.term) || Boolean(filter.program) || Boolean(filter.status);

export const hasReportDetailFilters = (input: ReportDetailFilterFields) =>
  Boolean(input.term) ||
  Boolean(input.program) ||
  Boolean(input.status) ||
  Boolean(input.adviser) ||
  Boolean(input.company) ||
  Boolean(input.sectionCourse) ||
  Boolean(input.company_manager) ||
  Boolean(input.from) ||
  Boolean(input.to);

const filterQuery = (filter: ReportFilterValues) => {
  const params = new URLSearchParams();

  if (filter.term) {
    params.set("term", filter.term);
  }

  if (filter.program) {
    params.set("program", filter.program);
  }

  if (filter.status) {
    params.set("status", filter.status);
  }

  return params.toString();
};

export const reportListExportHref = (filter: ReportFilterValues) => {
  const query = filterQuery(filter);

  return query ? `/admin/reports/export?${query}` : "/admin/reports/export";
};

export const reportSummaryHref = (slug: string, filter: ReportFilterValues) => {
  const query = filterQuery(filter);

  return query ? `/admin/reports/${slug}?${query}` : `/admin/reports/${slug}`;
};

export interface OjtSummaryCard {
  chip: string;
  icon: IconSvgElement;
  key: "active" | "completed" | "ended" | "placements";
  label: string;
  value: number;
}

const summaryCardDefinitions: readonly Omit<OjtSummaryCard, "value">[] = [
  {
    chip: "border-primary/25 bg-primary/10 text-primary",
    icon: Briefcase01Icon,
    key: "placements",
    label: "Placements",
  },
  {
    chip: "border-state-info-ink/30 bg-state-info-soft text-state-info-ink",
    icon: Activity01Icon,
    key: "active",
    label: "Active",
  },
  {
    chip: "border-state-success-ink/30 bg-state-success-soft text-state-success-ink",
    icon: CircleCheckIcon,
    key: "completed",
    label: "Completed",
  },
  {
    chip: "border-state-neutral-ink/30 bg-state-neutral-soft text-state-neutral-ink",
    icon: Flag01Icon,
    key: "ended",
    label: "Ended",
  },
];

export const ojtSummaryCards = (totals: OjtStatusTotals) => {
  const cards: OjtSummaryCard[] = summaryCardDefinitions.map((card) => ({
    ...card,
    value: totals[card.key],
  }));

  return cards;
};

export const ojtRecordedSummary = (aggregate: OjtAggregate) =>
  `${formatCount(aggregate.totals.recordedMinutes, "minute")} recorded across the selected scope.`;

export const ojtProgramColumns: readonly ReportTableColumn<OjtProgramRow>[] = [
  { id: "program", label: "Program", value: (row) => row.programCode },
  {
    align: "right",
    id: "placements",
    label: "Placements",
    value: (row) => row.placements,
  },
  {
    align: "right",
    id: "active",
    label: "Active",
    value: (row) => row.active,
  },
  {
    align: "right",
    id: "completed",
    label: "Completed",
    value: (row) => row.completed,
  },
  {
    align: "right",
    id: "ended",
    label: "Ended",
    value: (row) => row.ended,
  },
  {
    align: "right",
    id: "recordedMinutes",
    label: "Recorded minutes",
    value: (row) => row.recordedMinutes,
  },
  {
    align: "right",
    id: "targetMinutes",
    label: "Target minutes",
    value: (row) => row.targetMinutes ?? "Not set",
  },
];

export const ojtTermColumns: readonly ReportTableColumn<OjtTermRow>[] = [
  { id: "term", label: "Term", value: (row) => row.termCode },
  {
    align: "right",
    id: "placements",
    label: "Placements",
    value: (row) => row.placements,
  },
  {
    align: "right",
    id: "active",
    label: "Active",
    value: (row) => row.active,
  },
  {
    align: "right",
    id: "completed",
    label: "Completed",
    value: (row) => row.completed,
  },
  {
    align: "right",
    id: "ended",
    label: "Ended",
    value: (row) => row.ended,
  },
  {
    align: "right",
    id: "recordedMinutes",
    label: "Recorded minutes",
    value: (row) => row.recordedMinutes,
  },
];

export interface ReportCellDisplay {
  className: string;
  text: string;
}

export const ojtProgramCell = (row: OjtProgramRow, columnId: string) => {
  switch (columnId) {
    case "program": {
      return { className: "font-medium", text: row.programCode };
    }

    case "placements": {
      return { className: "tabular-nums", text: String(row.placements) };
    }

    case "active": {
      return { className: "tabular-nums", text: String(row.active) };
    }

    case "completed": {
      return { className: "tabular-nums", text: String(row.completed) };
    }

    case "ended": {
      return { className: "tabular-nums", text: String(row.ended) };
    }

    case "recordedMinutes": {
      return {
        className: "tabular-nums",
        text: String(row.recordedMinutes),
      };
    }

    case "targetMinutes": {
      return {
        className: "tabular-nums",
        text: String(row.targetMinutes ?? "Not set"),
      };
    }

    default: {
      return { className: "tabular-nums", text: "" };
    }
  }
};

export const ojtTermCell = (row: OjtTermRow, columnId: string) => {
  switch (columnId) {
    case "term": {
      return { className: "font-medium", text: row.termCode };
    }

    case "placements": {
      return { className: "tabular-nums", text: String(row.placements) };
    }

    case "active": {
      return { className: "tabular-nums", text: String(row.active) };
    }

    case "completed": {
      return { className: "tabular-nums", text: String(row.completed) };
    }

    case "ended": {
      return { className: "tabular-nums", text: String(row.ended) };
    }

    case "recordedMinutes": {
      return {
        className: "tabular-nums",
        text: String(row.recordedMinutes),
      };
    }

    default: {
      return { className: "tabular-nums", text: "" };
    }
  }
};

export interface ReportListInput {
  aggregate:
    | { message?: string; ok: false }
    | { ok: true; value: OjtAggregate };
  program: string;
  programs: readonly ReportFilterOption[];
  status: string;
  summaries:
    | { message?: string; ok: false }
    | { ok: true; value: readonly ReportSummary[] };
  term: string;
  terms: readonly ReportFilterOption[];
}

export interface ReportSummaryCard {
  href: string;
  rowCountLabel: string;
  slug: string;
  title: string;
  updatedLabel: string;
}

export interface ReportListView {
  exportHref: string;
  filter: ReportFilterValues;
  hasActiveFilters: boolean;
  options: ReportFilterOptions;
  overviewCards: OjtSummaryCard[];
  recordedSummary: string;
  summaryCards: ReportSummaryCard[];
}

export const reportListView = (input: ReportListInput) => {
  const filter = reportFilterValues(input);
  const aggregate = input.aggregate.ok ? input.aggregate.value : null;

  const view: ReportListView = {
    exportHref: reportListExportHref(filter),
    filter,
    hasActiveFilters: hasReportListFilters(filter),
    options: reportFilterOptions(input),
    overviewCards: aggregate === null ? [] : ojtSummaryCards(aggregate.totals),
    recordedSummary: aggregate === null ? "" : ojtRecordedSummary(aggregate),
    summaryCards: input.summaries.ok
      ? input.summaries.value.map((summary) => ({
          href: reportSummaryHref(summary.slug, filter),
          rowCountLabel: formatCount(summary.rowCount, "row"),
          slug: summary.slug,
          title: summary.title,
          updatedLabel:
            summary.updatedAt !== null && summary.updatedAt !== ""
              ? formatDateTime(summary.updatedAt)
              : "not recorded",
        }))
      : [],
  };

  return view;
};

export type ReportDetailRow = Readonly<
  Record<string, string | number | null | undefined>
>;

export type IndexedReportRow = ReportDetailRow & { readonly __index: number };

export const indexedReportRows = (rows: readonly ReportDetailRow[]) => {
  const indexed: IndexedReportRow[] = rows.map((row, index) => ({
    ...row,
    __index: index,
  }));

  return indexed;
};

export const reportDetailColumns = (definition: ReportDefinition | null) => {
  const columns: ReportTableColumn<IndexedReportRow>[] = (
    definition?.columns ?? []
  ).map((column) => {
    const base = {
      id: column.key,
      label: column.label,
      value: (row: IndexedReportRow) => row[column.key] ?? "Not set",
    };

    if (column.format === "integer") {
      return { ...base, align: "right" as const };
    }

    return base;
  });

  return columns;
};

const cellText = (
  value: string | number | null | undefined,
  format: string | undefined
) => {
  if (value === null || value === undefined || value === "") {
    return "Not set";
  }

  if (format === "date") {
    return formatDate(String(value));
  }

  if (format === "datetime") {
    return formatDateTime(String(value));
  }

  return String(value);
};

export const reportDetailCell = (
  row: ReportDetailRow,
  columnId: string,
  definition: ReportDefinition | null
) => {
  const column = definition?.columns.find((entry) => entry.key === columnId);

  return cellText(row[columnId], column?.format);
};

export const reportDetailExportHref = (
  definition: ReportDefinition | null,
  exportQuery: string
) => {
  const slug = definition?.slug ?? "";

  return exportQuery
    ? `/admin/reports/${slug}/export?${exportQuery}`
    : `/admin/reports/${slug}/export`;
};

export const reportPageHref = (
  target: number,
  size: number,
  exportQuery: string,
  slug: string
) => {
  const params = new URLSearchParams(exportQuery);

  params.set("size", String(size));
  params.set("page", String(target));

  return `/admin/reports/${slug}?${params.toString()}`;
};

export interface ReportDetailInput extends ReportDetailFilterFields {
  definition: ReportDefinition | null;
  exportQuery: string;
  page: {
    page: number;
    pageCount: number;
    rows: readonly ReportDetailRow[];
    size: number;
  };
  programs: readonly ReportFilterOption[];
  rowCount: number;
  terms: readonly ReportFilterOption[];
  updatedAt: string | null;
}

export interface ReportDetailView {
  columns: ReportTableColumn<IndexedReportRow>[];
  description: string;
  exportHref: string;
  filters: readonly string[];
  hasActiveFilters: boolean;
  nextHref: string | null;
  options: ReportFilterOptions;
  previousHref: string | null;
  reportRows: IndexedReportRow[];
  rowCountLabel: string;
  title: string;
  updatedLabel: string;
}

export const reportDetailView = (input: ReportDetailInput) => {
  const slug = input.definition?.slug ?? "";

  const pageHref = (target: number) =>
    reportPageHref(target, input.page.size, input.exportQuery, slug);

  const view: ReportDetailView = {
    columns: reportDetailColumns(input.definition),
    description: input.definition?.description ?? "",
    exportHref: reportDetailExportHref(input.definition, input.exportQuery),
    filters: input.definition?.filters ?? [],
    hasActiveFilters: hasReportDetailFilters(input),
    nextHref:
      input.page.page < input.page.pageCount
        ? pageHref(input.page.page + 1)
        : null,
    options: reportFilterOptions(input),
    previousHref: input.page.page > 1 ? pageHref(input.page.page - 1) : null,
    reportRows: indexedReportRows(input.page.rows),
    rowCountLabel: formatCount(input.rowCount, "row"),
    title: input.definition?.title ?? "Report",
    updatedLabel:
      input.updatedAt !== null && input.updatedAt !== ""
        ? formatDateTime(input.updatedAt)
        : "not recorded",
  };

  return view;
};
