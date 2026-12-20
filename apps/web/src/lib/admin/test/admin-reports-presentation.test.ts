import type {
  OjtAggregate,
  OjtProgramRow,
  OjtTermRow,
  ReportDefinition,
} from "@catalyst-v2/core/reporting";
import { describe, expect, it } from "vite-plus/test";

import { formatDate, formatDateTime } from "@/lib/admin/format";
import {
  reportDetailCell,
  reportDetailExportHref,
  reportDetailView,
  reportFilterOptions,
  reportFilterValues,
  reportListExportHref,
  reportListView,
  reportPageHref,
  reportSummaryHref,
  syncReportFilterValues,
  hasReportDetailFilters,
  hasReportListFilters,
  indexedReportRows,
  ojtProgramCell,
  ojtProgramColumns,
  ojtRecordedSummary,
  ojtSummaryCards,
  ojtTermCell,
  ojtTermColumns,
} from "@/lib/admin/reports-presentation";
import type {
  ReportListInput,
  ReportDetailInput,
} from "@/lib/admin/reports-presentation";

const programRowOf: (overrides?: Partial<OjtProgramRow>) => OjtProgramRow = (
  overrides = {}
) => ({
  active: 2,
  completed: 1,
  ended: 1,
  placements: 4,
  programCode: "BSCE",
  programId: "prog-1",
  recordedMinutes: 100,
  targetMinutes: 200,
  ...overrides,
});

const termRowOf: (overrides?: Partial<OjtTermRow>) => OjtTermRow = (
  overrides = {}
) => ({
  active: 2,
  completed: 1,
  ended: 1,
  placements: 4,
  recordedMinutes: 100,
  termCode: "2026-2027-1",
  termId: "term-1",
  ...overrides,
});

const aggregateOf: (overrides?: Partial<OjtAggregate>) => OjtAggregate = (
  overrides = {}
) => ({
  byProgram: [programRowOf()],
  byTerm: [termRowOf()],
  totals: {
    active: 2,
    completed: 1,
    ended: 1,
    placements: 4,
    recordedMinutes: 125,
  },
  ...overrides,
});

const definitionOf: (
  overrides?: Partial<ReportDefinition>
) => ReportDefinition = (overrides = {}) => ({
  columns: [
    { key: "studentId", label: "Student ID" },
    { key: "studentName", label: "Name" },
    { key: "approvedHours", label: "Approved hours", format: "integer" },
    { key: "startsAt", label: "Start", format: "date" },
  ],
  description: "The hours each student holds and the hours that remain.",
  filters: ["term", "program", "status"],
  hasRows: true,
  slug: "student-progress",
  title: "Student progress",
  ...overrides,
});

const optionOf = (label: string, value: string) => ({ label, value });

const listInputOf: (overrides?: Partial<ReportListInput>) => ReportListInput = (
  overrides = {}
) => ({
  aggregate: { ok: true, value: aggregateOf() },
  program: "",
  programs: [optionOf("BSCE · Civil Engineering", "bsce")],
  status: "",
  summaries: {
    ok: true,
    value: [
      {
        rowCount: 3,
        slug: "student-progress",
        title: "Student progress",
        updatedAt: "2026-12-20T04:54:52.000Z",
      },
      {
        rowCount: 1,
        slug: "company-engagement",
        title: "Company engagement",
        updatedAt: null,
      },
    ],
  },
  term: "",
  terms: [optionOf("2026-2027-1 · First Semester", "term-1")],
  ...overrides,
});

const detailInputOf: (
  overrides?: Partial<ReportDetailInput>
) => ReportDetailInput = (overrides = {}) => ({
  adviser: "",
  company: "",
  company_manager: "",
  definition: definitionOf(),
  exportQuery: "term=term-1",
  from: "",
  page: {
    page: 2,
    pageCount: 3,
    rows: [
      {
        approvedHours: 8,
        startsAt: "2026-01-15",
        studentId: "2026-0001",
        studentName: "Mika Reyes",
      },
    ],
    size: 20,
  },
  program: "",
  programs: [optionOf("BSCE · Civil Engineering", "bsce")],
  rowCount: 1,
  sectionCourse: "",
  status: "active",
  term: "term-1",
  terms: [optionOf("2026-2027-1 · First Semester", "term-1")],
  to: "",
  updatedAt: "2026-12-20T04:54:52.000Z",
  ...overrides,
});

describe("the report filter helpers", () => {
  it("builds the report filter options with an all option first", () => {
    const options = reportFilterOptions({
      programs: [optionOf("BSCE · Civil Engineering", "bsce")],
      terms: [optionOf("2026-2027-1 · First Semester", "term-1")],
    });

    expect(options.termOptions).toStrictEqual([
      { label: "All terms", value: "" },
      { label: "2026-2027-1 · First Semester", value: "term-1" },
    ]);
    expect(options.programOptions).toStrictEqual([
      { label: "All programs", value: "" },
      { label: "BSCE · Civil Engineering", value: "bsce" },
    ]);
    expect(options.statusOptions).toStrictEqual([
      { label: "All statuses", value: "" },
      { label: "Active", value: "active" },
      { label: "Completed", value: "completed" },
      { label: "Ended", value: "ended" },
    ]);
  });

  it("copies the filter values and keeps the current object when nothing changed", () => {
    const values = reportFilterValues({
      program: "bsce",
      status: "active",
      term: "term-1",
    });

    expect(values).toStrictEqual({
      program: "bsce",
      status: "active",
      term: "term-1",
    });
    expect(
      syncReportFilterValues(values, {
        program: "bsce",
        status: "active",
        term: "term-1",
      })
    ).toBe(values);

    const changed = syncReportFilterValues(values, {
      program: "bsit",
      status: "completed",
      term: "term-2",
    });

    expect(changed).not.toBe(values);
    expect(changed).toStrictEqual({
      program: "bsit",
      status: "completed",
      term: "term-2",
    });
  });

  it("detects active list filters on every filter field", () => {
    expect({
      all: hasReportListFilters({ program: "", status: "", term: "" }),
      program: hasReportListFilters({ program: "bsce", status: "", term: "" }),
      status: hasReportListFilters({ program: "", status: "active", term: "" }),
      term: hasReportListFilters({ program: "", status: "", term: "term-1" }),
    }).toStrictEqual({
      all: false,
      program: true,
      status: true,
      term: true,
    });
  });

  it("detects active detail filters on every filter field", () => {
    const base = {
      adviser: "",
      company: "",
      company_manager: "",
      from: "",
      program: "",
      sectionCourse: "",
      status: "",
      term: "",
      to: "",
    };

    expect({
      adviser: hasReportDetailFilters({ ...base, adviser: "adv-1" }),
      all: hasReportDetailFilters(base),
      company: hasReportDetailFilters({ ...base, company: "co-1" }),
      companyManager: hasReportDetailFilters({
        ...base,
        company_manager: "mgr-1",
      }),
      from: hasReportDetailFilters({ ...base, from: "2026-01-01" }),
      program: hasReportDetailFilters({ ...base, program: "bsce" }),
      sectionCourse: hasReportDetailFilters({
        ...base,
        sectionCourse: "sec-1",
      }),
      status: hasReportDetailFilters({ ...base, status: "active" }),
      term: hasReportDetailFilters({ ...base, term: "term-1" }),
      to: hasReportDetailFilters({ ...base, to: "2026-12-31" }),
    }).toStrictEqual({
      adviser: true,
      all: false,
      company: true,
      companyManager: true,
      from: true,
      program: true,
      sectionCourse: true,
      status: true,
      term: true,
      to: true,
    });
  });

  it("builds the list export and summary links with the query in order", () => {
    const empty = { program: "", status: "", term: "" };
    const filter = { program: "bsce", status: "active", term: "term-1" };

    expect(reportListExportHref(empty)).toBe("/admin/reports/export");
    expect(reportListExportHref(filter)).toBe(
      "/admin/reports/export?term=term-1&program=bsce&status=active"
    );
    expect(reportSummaryHref("student-progress", empty)).toBe(
      "/admin/reports/student-progress"
    );
    expect(reportSummaryHref("student-progress", filter)).toBe(
      "/admin/reports/student-progress?term=term-1&program=bsce&status=active"
    );
  });
});

describe("the OJT aggregate presentation", () => {
  it("derives the summary cards and recorded summary from the totals", () => {
    const { totals } = aggregateOf();
    const cards = ojtSummaryCards(totals);

    expect(
      cards.map((card) => ({
        chip: card.chip,
        key: card.key,
        label: card.label,
        value: card.value,
      }))
    ).toStrictEqual([
      {
        chip: "border-primary/25 bg-primary/10 text-primary",
        key: "placements",
        label: "Placements",
        value: 4,
      },
      {
        chip: "border-state-info-ink/30 bg-state-info-soft text-state-info-ink",
        key: "active",
        label: "Active",
        value: 2,
      },
      {
        chip: "border-state-success-ink/30 bg-state-success-soft text-state-success-ink",
        key: "completed",
        label: "Completed",
        value: 1,
      },
      {
        chip: "border-state-neutral-ink/30 bg-state-neutral-soft text-state-neutral-ink",
        key: "ended",
        label: "Ended",
        value: 1,
      },
    ]);
    expect(cards.every((card) => card.icon !== undefined)).toBeTruthy();
    expect(ojtRecordedSummary(aggregateOf())).toBe(
      "125 minutes recorded across the selected scope."
    );
  });

  it("defines the program and term columns in order", () => {
    expect(
      ojtProgramColumns.map((column) => ({
        align: column.align,
        id: column.id,
        label: column.label,
      }))
    ).toStrictEqual([
      { align: undefined, id: "program", label: "Program" },
      { align: "right", id: "placements", label: "Placements" },
      { align: "right", id: "active", label: "Active" },
      { align: "right", id: "completed", label: "Completed" },
      { align: "right", id: "ended", label: "Ended" },
      { align: "right", id: "recordedMinutes", label: "Recorded minutes" },
      { align: "right", id: "targetMinutes", label: "Target minutes" },
    ]);
    expect(
      ojtTermColumns.map((column) => ({
        align: column.align,
        id: column.id,
        label: column.label,
      }))
    ).toStrictEqual([
      { align: undefined, id: "term", label: "Term" },
      { align: "right", id: "placements", label: "Placements" },
      { align: "right", id: "active", label: "Active" },
      { align: "right", id: "completed", label: "Completed" },
      { align: "right", id: "ended", label: "Ended" },
      { align: "right", id: "recordedMinutes", label: "Recorded minutes" },
    ]);
  });

  it("maps each program and term cell to its class and text", () => {
    const program = programRowOf();
    const term = termRowOf();

    expect([
      ojtProgramCell(program, "program"),
      ojtProgramCell(program, "placements"),
      ojtProgramCell(program, "targetMinutes"),
      ojtProgramCell(programRowOf({ targetMinutes: null }), "targetMinutes"),
      ojtTermCell(term, "term"),
      ojtTermCell(term, "recordedMinutes"),
    ]).toStrictEqual([
      { className: "font-medium", text: "BSCE" },
      { className: "tabular-nums", text: "4" },
      { className: "tabular-nums", text: "200" },
      { className: "tabular-nums", text: "Not set" },
      { className: "font-medium", text: "2026-2027-1" },
      { className: "tabular-nums", text: "100" },
    ]);
  });
});

describe("the report list view", () => {
  it("derives the filters, links, cards, and summary values", () => {
    const view = reportListView(
      listInputOf({
        program: "bsce",
        status: "active",
        term: "term-1",
      })
    );

    expect({
      exportHref: view.exportHref,
      filter: view.filter,
      hasActiveFilters: view.hasActiveFilters,
      overviewCards: view.overviewCards.map((card) => ({
        key: card.key,
        label: card.label,
        value: card.value,
      })),
      recordedSummary: view.recordedSummary,
      summaryCards: view.summaryCards,
    }).toStrictEqual({
      exportHref:
        "/admin/reports/export?term=term-1&program=bsce&status=active",
      filter: {
        program: "bsce",
        status: "active",
        term: "term-1",
      },
      hasActiveFilters: true,
      overviewCards: [
        { key: "placements", label: "Placements", value: 4 },
        { key: "active", label: "Active", value: 2 },
        { key: "completed", label: "Completed", value: 1 },
        { key: "ended", label: "Ended", value: 1 },
      ],
      recordedSummary: "125 minutes recorded across the selected scope.",
      summaryCards: [
        {
          href: "/admin/reports/student-progress?term=term-1&program=bsce&status=active",
          rowCountLabel: "3 rows",
          slug: "student-progress",
          title: "Student progress",
          updatedLabel: formatDateTime("2026-12-20T04:54:52.000Z"),
        },
        {
          href: "/admin/reports/company-engagement?term=term-1&program=bsce&status=active",
          rowCountLabel: "1 row",
          slug: "company-engagement",
          title: "Company engagement",
          updatedLabel: "not recorded",
        },
      ],
    });
  });

  it("keeps the aggregate and summary cards empty when both reads fail", () => {
    const view = reportListView(
      listInputOf({
        aggregate: { message: "OJT totals did not load", ok: false },
        summaries: { message: "Report summaries did not load", ok: false },
      })
    );

    expect(view.hasActiveFilters).toBeFalsy();
    expect(view.overviewCards).toStrictEqual([]);
    expect(view.recordedSummary).toBe("");
    expect(view.summaryCards).toStrictEqual([]);
  });
});

describe("the report detail view", () => {
  it("derives the columns, indexed rows, filters, options, links, and labels", () => {
    const view = reportDetailView(detailInputOf());

    expect({
      columns: view.columns.map((column) => ({
        align: column.align,
        id: column.id,
        label: column.label,
      })),
      description: view.description,
      exportHref: view.exportHref,
      filters: view.filters,
      hasActiveFilters: view.hasActiveFilters,
      nextHref: view.nextHref,
      previousHref: view.previousHref,
      reportRows: view.reportRows.map((row) => ({
        __index: row.__index,
        studentId: row["studentId"],
      })),
      rowCountLabel: view.rowCountLabel,
      termOptions: view.options.termOptions,
      title: view.title,
      updatedLabel: view.updatedLabel,
    }).toStrictEqual({
      columns: [
        { align: undefined, id: "studentId", label: "Student ID" },
        { align: undefined, id: "studentName", label: "Name" },
        { align: "right", id: "approvedHours", label: "Approved hours" },
        { align: undefined, id: "startsAt", label: "Start" },
      ],
      description: "The hours each student holds and the hours that remain.",
      exportHref: "/admin/reports/student-progress/export?term=term-1",
      filters: ["term", "program", "status"],
      hasActiveFilters: true,
      nextHref: "/admin/reports/student-progress?term=term-1&size=20&page=3",
      previousHref:
        "/admin/reports/student-progress?term=term-1&size=20&page=1",
      reportRows: [{ __index: 0, studentId: "2026-0001" }],
      rowCountLabel: "1 row",
      termOptions: [
        { label: "All terms", value: "" },
        { label: "2026-2027-1 · First Semester", value: "term-1" },
      ],
      title: "Student progress",
      updatedLabel: formatDateTime("2026-12-20T04:54:52.000Z"),
    });
  });

  it("hides the pager links on a single page and keeps inactive filters false", () => {
    const view = reportDetailView(
      detailInputOf({
        adviser: "",
        company: "",
        company_manager: "",
        exportQuery: "",
        from: "",
        page: {
          page: 1,
          pageCount: 1,
          rows: [{ studentName: "Mika Reyes" }],
          size: 20,
        },
        program: "",
        sectionCourse: "",
        status: "",
        term: "",
        to: "",
        updatedAt: null,
      })
    );

    expect(view.hasActiveFilters).toBeFalsy();
    expect(view.previousHref).toBeNull();
    expect(view.nextHref).toBeNull();
    expect(view.exportHref).toBe("/admin/reports/student-progress/export");
    expect(view.updatedLabel).toBe("not recorded");
  });

  it("uses the report fallbacks when the definition did not load", () => {
    const view = reportDetailView(
      detailInputOf({
        definition: null,
        exportQuery: "",
        page: { page: 1, pageCount: 1, rows: [], size: 20 },
        rowCount: 0,
        updatedAt: null,
      })
    );

    expect({
      columns: view.columns,
      description: view.description,
      exportHref: view.exportHref,
      filters: view.filters,
      reportRows: view.reportRows,
      rowCountLabel: view.rowCountLabel,
      title: view.title,
    }).toStrictEqual({
      columns: [],
      description: "",
      exportHref: "/admin/reports//export",
      filters: [],
      reportRows: [],
      rowCountLabel: "0 rows",
      title: "Report",
    });
  });

  it("builds pagination links for any target page", () => {
    expect(
      reportPageHref(1, 50, "term=term-1&program=bsce", "student-progress")
    ).toBe(
      "/admin/reports/student-progress?term=term-1&program=bsce&size=50&page=1"
    );
    expect(reportDetailExportHref(null, "term=term-1")).toBe(
      "/admin/reports//export?term=term-1"
    );
  });

  it("indexes report rows in order", () => {
    expect(
      indexedReportRows([{ studentName: "A" }, { studentName: "B" }])
    ).toStrictEqual([
      { __index: 0, studentName: "A" },
      { __index: 1, studentName: "B" },
    ]);
  });

  it("maps each report cell value with its column format", () => {
    const definition = definitionOf();

    const row = {
      approvedHours: 8,
      startsAt: "2026-01-15",
      studentId: "2026-0001",
      studentName: "Mika Reyes",
    };

    expect({
      approvedHours: reportDetailCell(row, "approvedHours", definition),
      empty: reportDetailCell({ studentName: "" }, "studentName", definition),
      missing: reportDetailCell(
        { approvedHours: null },
        "approvedHours",
        definition
      ),
      startsAt: reportDetailCell(row, "startsAt", definition),
      studentName: reportDetailCell(row, "studentName", definition),
    }).toStrictEqual({
      approvedHours: "8",
      empty: "Not set",
      missing: "Not set",
      startsAt: formatDate("2026-01-15"),
      studentName: "Mika Reyes",
    });
  });
});
