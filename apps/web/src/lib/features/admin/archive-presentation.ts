import type {
  ArchiveField,
  ArchiveItem,
  ArchiveRecord,
} from "@catalyst-v2/core/reporting";

import { formatDateTime, formatStatus, matchCount } from "./format.ts";
import type { FilterOption, TableColumn } from "./presentation-types.ts";

export type ArchiveRow = Omit<ArchiveItem, "type"> & { type: string };

export type ArchiveRecordField = ArchiveField;

export type ArchiveRecordData = Omit<
  ArchiveRecord,
  "children" | "fields" | "type"
> & {
  children: readonly ArchiveRecordField[];
  fields: readonly ArchiveRecordField[];
  type: string;
};

export type ArchiveTableColumn<Row> = TableColumn<Row>;

export type ArchiveFilterOption = FilterOption;

export interface ArchiveFilterValues {
  search?: string;
  from: string;
  to: string;
  type: string;
}

export interface ArchivePageSlice {
  page: number;
  pageCount: number;
  rows: readonly ArchiveRow[];
  size: number;
  total: number;
}

export type ArchiveRecordsRead =
  | { message?: string; ok: false }
  | { ok: true; value?: unknown };

export type ArchiveRecordRead =
  | { message?: string; ok: false }
  | { ok: true; value: ArchiveRecordData };

export interface ArchiveListInput extends ArchiveFilterValues {
  page: ArchivePageSlice;
  record: ArchiveRecordRead;
  recordId: string;
  records: ArchiveRecordsRead;
}

export type ArchiveCell =
  | { href: string; kind: "link"; text: string }
  | { kind: "status"; label: string }
  | { kind: "text"; text: string };

export interface ArchiveRecordView {
  archivedLabel: string;
  children: ArchiveRecordField[];
  fields: ArchiveRecordField[];
  title: string;
  typeLabel: string;
}

export interface ArchiveListView {
  cell: (row: ArchiveRow, columnId: string) => ArchiveCell;
  columns: readonly ArchiveTableColumn<ArchiveRow>[];
  filter: ArchiveFilterValues;
  hasActiveFilters: boolean;
  nextHref: string | null;
  page: number;
  pageCount: number;
  previousHref: string | null;
  recordErrorMessage: string;
  recordView: ArchiveRecordView | null;
  recordsErrorMessage: string;
  recordsOk: boolean;
  resultLabel: string;
  rows: ArchiveRow[];
  typeOptions: readonly ArchiveFilterOption[];
}

export const archiveTypeOptions: readonly ArchiveFilterOption[] = [
  { label: "All types", value: "all" },
  { label: "Term", value: "term" },
  { label: "Section", value: "section" },
  { label: "Student", value: "student" },
  { label: "Staff", value: "staff" },
  { label: "Program", value: "program" },
  { label: "Course", value: "course" },
  { label: "Announcement", value: "announcement" },
];

export const archiveFilterValues = (input: ArchiveFilterValues) => {
  const values: ArchiveFilterValues = {
    from: input.from,
    to: input.to,
    type: input.type,
  };

  if (input.search !== undefined && input.search !== "") {
    values.search = input.search;
  }

  return values;
};

export const syncArchiveFilterValues = (
  current: ArchiveFilterValues,
  next: ArchiveFilterValues
) =>
  current.search === next.search &&
  current.from === next.from &&
  current.to === next.to &&
  current.type === next.type
    ? current
    : { ...next };

export const hasArchiveFilters = (filter: ArchiveFilterValues) =>
  Boolean(filter.search) ||
  filter.type !== "all" ||
  Boolean(filter.from) ||
  Boolean(filter.to);

const archiveQuery = (filter: ArchiveFilterValues) => {
  const params = new URLSearchParams();

  if (filter.search !== undefined && filter.search !== "") {
    params.set("search", filter.search);
  }

  params.set("type", filter.type);

  if (filter.from) {
    params.set("from", filter.from);
  }

  if (filter.to) {
    params.set("to", filter.to);
  }

  return params;
};

export const archivePageHref = (
  filter: ArchiveFilterValues,
  size: number,
  target: number
) => {
  const params = archiveQuery(filter);

  params.set("size", String(size));
  params.set("page", String(target));

  return `/admin/archive?${params.toString()}`;
};

export const archiveRecordHref = (
  filter: ArchiveFilterValues,
  id: string,
  recordType: string
) => {
  const params = archiveQuery(filter);

  params.set("id", id);
  params.set("recordType", recordType);

  return `/admin/archive?${params.toString()}`;
};

export const archiveRowKey = (row: ArchiveRow) => `${row.type}:${row.id}`;

export const archiveColumns: readonly ArchiveTableColumn<ArchiveRow>[] = [
  { id: "title", label: "Title", value: (row) => row.title },
  { id: "type", label: "Type", value: (row) => formatStatus(row.type) },
  { id: "detail", label: "Detail", value: (row) => row.subtitle },
  {
    id: "archived",
    label: "Archived",
    value: (row) => formatDateTime(row.archivedAt),
  },
];

export const archiveCell = (
  row: ArchiveRow,
  columnId: string,
  filter: ArchiveFilterValues
) => {
  switch (columnId) {
    case "title": {
      return {
        href: archiveRecordHref(filter, row.id, row.type),
        kind: "link",
        text: row.title,
      } satisfies ArchiveCell;
    }

    case "type": {
      return {
        kind: "status",
        label: formatStatus(row.type),
      } satisfies ArchiveCell;
    }

    case "detail": {
      return { kind: "text", text: row.subtitle } satisfies ArchiveCell;
    }

    case "archived": {
      return {
        kind: "text",
        text: formatDateTime(row.archivedAt),
      } satisfies ArchiveCell;
    }

    default: {
      return { kind: "text", text: "" } satisfies ArchiveCell;
    }
  }
};

export const archiveRecordView = (record: ArchiveRecordData) => {
  const view: ArchiveRecordView = {
    archivedLabel:
      record.archivedAt !== null && record.archivedAt !== ""
        ? `Archived ${formatDateTime(record.archivedAt)}`
        : "Archived at an unknown time",
    children: record.children.map((child) => ({
      label: child.label,
      value: child.value,
    })),
    fields: record.fields.map((field) => ({
      label: field.label,
      value: field.value || "Not set",
    })),
    title: record.title,
    typeLabel: formatStatus(record.type),
  };

  return view;
};

export const archiveListView = (input: ArchiveListInput) => {
  const filter = archiveFilterValues(input);

  const pageHref = (target: number) =>
    archivePageHref(filter, input.page.size, target);

  const recordsOk = input.records.ok;
  const hasRecordId = input.recordId !== "";

  const recordView =
    hasRecordId && input.record.ok
      ? archiveRecordView(input.record.value)
      : null;

  const recordErrorMessage =
    hasRecordId && !input.record.ok ? (input.record.message ?? "") : "";

  const view: ArchiveListView = {
    cell: (row, columnId) => archiveCell(row, columnId, filter),
    columns: archiveColumns,
    filter,
    hasActiveFilters: hasArchiveFilters(filter),
    nextHref:
      input.page.page < input.page.pageCount
        ? pageHref(input.page.page + 1)
        : null,
    page: input.page.page,
    pageCount: input.page.pageCount,
    previousHref: input.page.page > 1 ? pageHref(input.page.page - 1) : null,
    recordErrorMessage,
    recordView,
    recordsErrorMessage: recordsOk ? "" : (input.records.message ?? ""),
    recordsOk,
    resultLabel: matchCount(input.page.total, "archived record"),
    rows: recordsOk ? [...input.page.rows] : [],
    typeOptions: archiveTypeOptions,
  };

  return view;
};
