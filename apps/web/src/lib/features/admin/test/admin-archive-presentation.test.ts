import { describe, expect, it } from "vite-plus/test";

import {
  archiveCell,
  archiveColumns,
  archiveFilterValues,
  archiveListView,
  archivePageHref,
  archiveRecordHref,
  archiveRecordView,
  archiveRowKey,
  archiveTypeOptions,
  hasArchiveFilters,
  syncArchiveFilterValues,
} from "@/lib/features/admin/archive-presentation";
import type {
  ArchiveListInput,
  ArchiveRecordData,
  ArchiveRow,
} from "@/lib/features/admin/archive-presentation";
import { formatDateTime, formatStatus } from "@/lib/features/admin/format";

const rowOf: (overrides?: Partial<ArchiveRow>) => ArchiveRow = (
  overrides = {}
) => ({
  archivedAt: "2052-01-15T00:00:00.000Z",
  href: "/admin/archive?id=term-1&recordType=term",
  id: "term-1",
  subtitle: "Term 2051-2052 First",
  title: "2051-2052 FIRST",
  type: "term",
  ...overrides,
});

const recordOf: (
  overrides?: Partial<ArchiveRecordData>
) => ArchiveRecordData = (overrides = {}) => ({
  archivedAt: "2052-01-15T00:00:00.000Z",
  children: [{ label: "Sections", value: "10" }],
  fields: [
    { label: "Code", value: "2051-2052 FIRST" },
    { label: "Name", value: "" },
  ],
  id: "term-1",
  title: "2051-2052 FIRST",
  type: "term",
  ...overrides,
});

const filterOf = (overrides = {}) => ({
  from: "",
  to: "",
  type: "all",
  ...overrides,
});

const pageOf = (overrides = {}) => ({
  page: 1,
  pageCount: 1,
  rows: [rowOf()],
  size: 20,
  total: 1,
  ...overrides,
});

const listInputOf: (
  overrides?: Partial<ArchiveListInput>
) => ArchiveListInput = (overrides = {}) => ({
  ...filterOf(),
  page: pageOf(),
  record: { message: "", ok: false },
  recordId: "",
  records: { ok: true, value: { rowCount: 1, rows: [rowOf()] } },
  ...overrides,
});

describe("the archive filter helpers", () => {
  it("copies the filter values and keeps the current object when nothing changed", () => {
    const values = archiveFilterValues(
      filterOf({ from: "2052-01-01", to: "2052-01-31", type: "term" })
    );

    expect(values).toStrictEqual(
      filterOf({ from: "2052-01-01", to: "2052-01-31", type: "term" })
    );
    expect(
      syncArchiveFilterValues(
        values,
        filterOf({ from: "2052-01-01", to: "2052-01-31", type: "term" })
      )
    ).toBe(values);

    const changed = syncArchiveFilterValues(
      values,
      filterOf({ from: "2052-02-01", to: "2052-01-31", type: "term" })
    );

    expect(changed).not.toBe(values);
    expect(changed.from).toBe("2052-02-01");
  });

  it("detects active archive filters on every field", () => {
    expect({
      all: hasArchiveFilters(filterOf()),
      from: hasArchiveFilters(filterOf({ from: "2052-01-01" })),
      to: hasArchiveFilters(filterOf({ to: "2052-01-31" })),
      type: hasArchiveFilters(filterOf({ type: "term" })),
    }).toStrictEqual({
      all: false,
      from: true,
      to: true,
      type: true,
    });
  });

  it("lists the archive type options in order", () => {
    expect(archiveTypeOptions).toStrictEqual([
      { label: "All types", value: "all" },
      { label: "Term", value: "term" },
      { label: "Section", value: "section" },
      { label: "Student", value: "student" },
      { label: "Staff", value: "staff" },
      { label: "Program", value: "program" },
      { label: "Course", value: "course" },
      { label: "Announcement", value: "announcement" },
    ]);
  });
});

describe("the archive table", () => {
  it("defines the archive columns in order with formatted values", () => {
    const row = rowOf();

    expect(
      archiveColumns.map((column) => ({
        id: column.id,
        label: column.label,
        value: column.value(row),
      }))
    ).toStrictEqual([
      { id: "title", label: "Title", value: "2051-2052 FIRST" },
      { id: "type", label: "Type", value: formatStatus("term") },
      { id: "detail", label: "Detail", value: "Term 2051-2052 First" },
      {
        id: "archived",
        label: "Archived",
        value: formatDateTime(row.archivedAt),
      },
    ]);
  });

  it("maps each archive cell to its display model", () => {
    const row = rowOf();
    const filter = filterOf({ from: "2052-01-01", type: "term" });

    expect([
      archiveCell(row, "title", filter),
      archiveCell(row, "type", filter),
      archiveCell(row, "detail", filter),
      archiveCell(row, "archived", filter),
    ]).toStrictEqual([
      {
        href: "/admin/archive?type=term&from=2052-01-01&id=term-1&recordType=term",
        kind: "link",
        text: "2051-2052 FIRST",
      },
      { kind: "status", label: "Term" },
      { kind: "text", text: "Term 2051-2052 First" },
      { kind: "text", text: formatDateTime(row.archivedAt) },
    ]);
  });

  it("builds the row key from the type and id", () => {
    expect(archiveRowKey(rowOf())).toBe("term:term-1");
    expect(archiveRowKey(rowOf({ id: "audit-9", type: "audit" }))).toBe(
      "audit:audit-9"
    );
  });
});

describe("the archive links", () => {
  it("builds the page link with type, dates, size, and page", () => {
    const filter = filterOf({
      from: "2052-01-01",
      to: "2052-01-31",
      type: "section_course",
    });

    expect(archivePageHref(filter, 20, 2)).toBe(
      "/admin/archive?type=section_course&from=2052-01-01&to=2052-01-31&size=20&page=2"
    );
  });

  it("builds the record link with type, dates, id, and record type", () => {
    const filter = filterOf({ to: "2052-01-31", type: "term" });

    expect(archiveRecordHref(filter, "term-1", "term")).toBe(
      "/admin/archive?type=term&to=2052-01-31&id=term-1&recordType=term"
    );
  });
});

describe("the archive record view", () => {
  it("formats the record labels and keeps every field with a fallback", () => {
    expect(archiveRecordView(recordOf())).toStrictEqual({
      archivedLabel: `Archived ${formatDateTime("2052-01-15T00:00:00.000Z")}`,
      children: [{ label: "Sections", value: "10" }],
      fields: [
        { label: "Code", value: "2051-2052 FIRST" },
        { label: "Name", value: "Not set" },
      ],
      title: "2051-2052 FIRST",
      typeLabel: "Term",
    });
  });

  it("names a missing archive time", () => {
    const view = archiveRecordView(recordOf({ archivedAt: null }));

    expect(view.archivedLabel).toBe("Archived at an unknown time");
  });
});

describe("the archive list view", () => {
  it("derives the rows, options, filters, labels, links, and record state", () => {
    const view = archiveListView(
      listInputOf({
        from: "2052-01-01",
        page: pageOf({ page: 2, pageCount: 3, size: 10, total: 21 }),
        record: { ok: true, value: recordOf() },
        recordId: "term-1",
        type: "term",
      })
    );

    expect({
      columns: view.columns.map((column) => column.id),
      hasActiveFilters: view.hasActiveFilters,
      nextHref: view.nextHref,
      page: view.page,
      pageCount: view.pageCount,
      previousHref: view.previousHref,
      recordErrorMessage: view.recordErrorMessage,
      recordView: view.recordView,
      recordsErrorMessage: view.recordsErrorMessage,
      recordsOk: view.recordsOk,
      resultLabel: view.resultLabel,
      rows: view.rows.map((row) => row.id),
      typeOptions: view.typeOptions,
    }).toStrictEqual({
      columns: ["title", "type", "detail", "archived"],
      hasActiveFilters: true,
      nextHref: "/admin/archive?type=term&from=2052-01-01&size=10&page=3",
      page: 2,
      pageCount: 3,
      previousHref: "/admin/archive?type=term&from=2052-01-01&size=10&page=1",
      recordErrorMessage: "",
      recordView: archiveRecordView(recordOf()),
      recordsErrorMessage: "",
      recordsOk: true,
      resultLabel: "21 archived records match.",
      rows: ["term-1"],
      typeOptions: archiveTypeOptions,
    });
  });

  it("surfaces the record and list errors and hides the pager on a single page", () => {
    const view = archiveListView(
      listInputOf({
        page: pageOf({ pageCount: 1, total: 0 }),
        record: { message: "Archived record did not load", ok: false },
        recordId: "missing",
        records: { message: "Archive did not load", ok: false },
      })
    );

    expect({
      nextHref: view.nextHref,
      previousHref: view.previousHref,
      recordErrorMessage: view.recordErrorMessage,
      recordView: view.recordView,
      recordsErrorMessage: view.recordsErrorMessage,
      recordsOk: view.recordsOk,
      rows: view.rows,
    }).toStrictEqual({
      nextHref: null,
      previousHref: null,
      recordErrorMessage: "Archived record did not load",
      recordView: null,
      recordsErrorMessage: "Archive did not load",
      recordsOk: false,
      rows: [],
    });
  });
});
