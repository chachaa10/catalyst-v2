import { describe, expect, it } from "vite-plus/test";

import {
  formatCount,
  formatDate,
  formatDateTime,
  formatStatus,
} from "@/lib/admin/format";
import {
  hasTermListFilters,
  initialTermCreateValues,
  initialTermDetailValues,
  sanitizeTermFormValues,
  syncTermFilterValues,
  termArchiveConfirmation,
  termArchiveOptions,
  termCreateStateOptions,
  termCreateSubmitLabel,
  termDetailHeading,
  termDetailSummary,
  termEditStateOptions,
  termFormModel,
  termListCell,
  termListColumns,
  termListResultLabel,
  termListView,
  termSemesterOptions,
  termStateFilterOptions,
  termStateSubmitLabel,
  termUpdateSubmitLabel,
} from "@/lib/admin/terms-presentation";
import type {
  TermDetailFact,
  TermFormValues,
  TermListRow,
} from "@/lib/admin/terms-presentation";

const termOf: (overrides?: Partial<TermListRow>) => TermListRow = (
  overrides = {}
) => ({
  archived: false,
  code: "2026-2027-1st",
  courseCount: 2,
  endsAt: "2026-12-20T00:00:00.000Z",
  id: "term-1",
  name: "2026-2027 A.Y. First Semester",
  sectionCount: 3,
  startsAt: "2026-08-01T00:00:00.000Z",
  state: "active",
  studentCount: 12,
  ...overrides,
});

const detailOf: (overrides?: Partial<TermDetailFact>) => TermDetailFact = (
  overrides = {}
) => ({
  ...termOf(),
  createdAt: "2026-01-02T00:00:00.000Z",
  endsDate: "2026-12-20",
  semester: "first",
  startsDate: "2026-08-01",
  updatedAt: "2026-01-03T00:00:00.000Z",
  ...overrides,
});

const valuesOf: (overrides?: Partial<TermFormValues>) => TermFormValues = (
  overrides = {}
) => ({
  endsAt: "",
  semester: "first",
  startsAt: "",
  state: "planned",
  ...overrides,
});

const ranges = [
  {
    endsAt: "2026-12-20",
    id: "term-1",
    startsAt: "2026-08-01",
  },
];

describe("the term list presentation", () => {
  it("exposes the fixed filter options", () => {
    expect(termArchiveOptions).toStrictEqual([
      { label: "Not archived", value: "" },
      { label: "Archived", value: "archived" },
      { label: "All", value: "all" },
    ]);
    expect(termStateFilterOptions).toStrictEqual([
      { label: "All states", value: "" },
      { label: "Planned", value: "planned" },
      { label: "Active", value: "active" },
      { label: "Closed", value: "closed" },
    ]);
  });

  it("builds the filter state and keeps the current object when nothing changed", () => {
    const { filter } = termListView({ state: "active" });

    expect(filter).toStrictEqual({ state: "active" });
    expect(syncTermFilterValues(filter, { state: "active" })).toBe(filter);

    const changed = syncTermFilterValues(filter, { state: "planned" });

    expect(changed).not.toBe(filter);
    expect(changed).toStrictEqual({ state: "planned" });
  });

  it("detects active filters and the list active flag", () => {
    expect({
      active: termListView({ state: "active" }).hasActiveFilters,
      closed: hasTermListFilters({ state: "closed" }),
      empty: hasTermListFilters({ state: "" }),
      inactive: termListView({ state: "" }).hasActiveFilters,
    }).toStrictEqual({
      active: true,
      closed: true,
      empty: false,
      inactive: false,
    });
  });

  it("labels the filtered term count", () => {
    expect(termListResultLabel(1)).toBe("1 term matches.");
    expect(termListResultLabel(3)).toBe("3 terms match.");
  });

  it("defines the term columns in order with their display values", () => {
    const term = termOf();

    expect(
      termListColumns.map((column) => ({
        align: column.align,
        id: column.id,
        label: column.label,
        value: column.value(term),
      }))
    ).toStrictEqual([
      { align: undefined, id: "name", label: "Name", value: term.name },
      { align: undefined, id: "code", label: "Code", value: term.code },
      {
        align: undefined,
        id: "state",
        label: "State",
        value: formatStatus(term.state),
      },
      {
        align: undefined,
        id: "starts",
        label: "Starts",
        value: formatDate(term.startsAt),
      },
      {
        align: undefined,
        id: "ends",
        label: "Ends",
        value: formatDate(term.endsAt),
      },
      { align: "right", id: "sections", label: "Sections", value: 3 },
      { align: "right", id: "courses", label: "Courses", value: 2 },
      { align: "right", id: "students", label: "Students", value: 12 },
    ]);
  });

  it("maps the archived state column value to Archived", () => {
    const archived = termListColumns.find((column) => column.id === "state");

    expect(archived?.value(termOf({ archived: true }))).toBe("Archived");
  });

  it("maps each term cell to its display kind", () => {
    const term = termOf();

    expect([
      termListCell(term, "name"),
      termListCell(term, "code"),
      termListCell(term, "state"),
      termListCell(term, "starts"),
      termListCell(term, "ends"),
      termListCell(term, "sections"),
      termListCell(term, "courses"),
      termListCell(term, "students"),
      termListCell(term, "unknown"),
    ]).toStrictEqual([
      {
        href: "/admin/terms/term-1",
        kind: "link",
        text: term.name,
      },
      { kind: "text", text: term.code },
      {
        kind: "badge",
        label: "Active",
        tone: "success",
      },
      {
        kind: "tabular",
        text: formatDate(term.startsAt),
      },
      {
        kind: "tabular",
        text: formatDate(term.endsAt),
      },
      { kind: "numeric", text: "3 sections" },
      { kind: "numeric", text: "2 courses" },
      { kind: "numeric", text: "12 students" },
      { kind: "none" },
    ]);
  });

  it("maps an archived term cell to a neutral badge", () => {
    expect(
      termListCell(termOf({ archived: true, state: "closed" }), "state")
    ).toStrictEqual({
      kind: "badge",
      label: "Archived",
      tone: "neutral",
    });
  });
});

describe("the term create form model", () => {
  it("starts with the planned state and first semester", () => {
    expect(initialTermCreateValues()).toStrictEqual({
      endsAt: "",
      semester: "first",
      startsAt: "",
      state: "planned",
    });
  });

  it("lists the semester and create state options", () => {
    expect(termSemesterOptions).toStrictEqual([
      { label: "First Semester", value: "first" },
      { label: "Second Semester", value: "second" },
      { label: "Mid Year", value: "summer" },
    ]);
    expect(termCreateStateOptions).toStrictEqual([
      { label: "Planned", value: "planned" },
      { label: "Active", value: "active" },
    ]);
    expect(termEditStateOptions).toStrictEqual([
      { label: "Planned", value: "planned" },
      { label: "Active", value: "active" },
      { label: "Closed", value: "closed" },
    ]);
  });

  it("generates the term identity and create prompt", () => {
    const model = termFormModel({
      mode: "create",
      termRanges: ranges,
      values: valuesOf({
        endsAt: "2031-12-18",
        startsAt: "2031-08-17",
      }),
    });

    expect({
      identity: model.identity,
      identityPlaceholder: model.identityPlaceholder,
      validSemester: model.validSemester,
    }).toStrictEqual({
      identity: {
        academicYear: "2031-2032",
        code: "2031-2032-1st",
        name: "2031-2032 A.Y. First Semester",
      },
      identityPlaceholder: "Enter a start date to preview the term name",
      validSemester: "first",
    });
    expect({
      dateErrorId: model.dateErrorId,
      endsAtError: model.endsAtError,
      overlapError: model.overlapError,
      rangeTooShort: model.rangeTooShort,
      startsAtError: model.startsAtError,
      submitDisabled: model.submitDisabled,
    }).toStrictEqual({
      dateErrorId: null,
      endsAtError: null,
      overlapError: false,
      rangeTooShort: false,
      startsAtError: undefined,
      submitDisabled: false,
    });
  });

  it("prompts for a semester when the semester is missing", () => {
    const model = termFormModel({
      mode: "create",
      termRanges: ranges,
      values: valuesOf({ semester: "" }),
    });

    expect(model.validSemester).toBeUndefined();
    expect(model.identity).toBeNull();
    expect(model.identityPlaceholder).toBe(
      "Choose a semester to preview the term name"
    );
  });

  it("shows the edit prompt wording", () => {
    expect(
      termFormModel({
        mode: "edit",
        termRanges: ranges,
        values: valuesOf({ semester: "" }),
      }).identityPlaceholder
    ).toBe("Choose a semester to preview the term name.");
    expect(
      termFormModel({
        mode: "edit",
        termRanges: ranges,
        values: valuesOf({ startsAt: "2031-08-17" }),
      }).identityPlaceholder
    ).toBe("Enter a valid start date to preview the term name.");
  });

  it("flags a range shorter than three months and disables submit", () => {
    const model = termFormModel({
      mode: "create",
      termRanges: ranges,
      values: valuesOf({
        endsAt: "2041-10-17",
        startsAt: "2041-08-17",
      }),
    });

    expect(model.rangeTooShort).toBeTruthy();
    expect(model.submitDisabled).toBeTruthy();
    expect(model.dateErrorId).toBe("endsAt-range-error");
    expect(model.endsAtError).toStrictEqual({
      id: "endsAt-range-error",
      message: "End date must be at least 3 months after the start date.",
    });
  });

  it("flags an overlap with another term and lets the edit form exclude itself", () => {
    const overlapping = termFormModel({
      mode: "create",
      termRanges: ranges,
      values: valuesOf({
        endsAt: "2026-12-30",
        startsAt: "2026-09-01",
      }),
    });

    expect({
      dateErrorId: overlapping.dateErrorId,
      endsAtError: overlapping.endsAtError,
      overlapError: overlapping.overlapError,
      rangeTooShort: overlapping.rangeTooShort,
    }).toStrictEqual({
      dateErrorId: "endsAt-overlap-error",
      endsAtError: {
        id: "endsAt-overlap-error",
        message: "Term dates overlap an existing term.",
      },
      overlapError: true,
      rangeTooShort: false,
    });

    const editing = termFormModel({
      excludeTermId: "term-1",
      mode: "edit",
      termRanges: ranges,
      values: valuesOf({
        endsAt: "2026-12-30",
        startsAt: "2026-09-01",
      }),
    });

    expect({
      dateErrorId: editing.dateErrorId,
      overlapError: editing.overlapError,
    }).toStrictEqual({
      dateErrorId: null,
      overlapError: false,
    });
  });

  it("prefers the range error over the overlap error", () => {
    const model = termFormModel({
      mode: "create",
      termRanges: ranges,
      values: valuesOf({
        endsAt: "2026-10-01",
        startsAt: "2026-09-01",
      }),
    });

    expect(model.rangeTooShort).toBeTruthy();
    expect(model.overlapError).toBeTruthy();
    expect(model.endsAtError).toStrictEqual({
      id: "endsAt-range-error",
      message: "End date must be at least 3 months after the start date.",
    });
  });

  it("passes through server field errors", () => {
    const raw = termFormModel({
      fieldErrors: {
        endsAt: "Enter an end date.",
        semester: "Choose a semester.",
        startsAt: "Enter a start date.",
      },
      mode: "create",
      termRanges: ranges,
      values: valuesOf({ startsAt: "2031-08-17" }),
    });

    expect({
      endsAtError: raw.endsAtError,
      semesterError: raw.semesterError,
      startsAtError: raw.startsAtError,
    }).toStrictEqual({
      endsAtError: { message: "Enter an end date." },
      semesterError: "Choose a semester.",
      startsAtError: "Enter a start date.",
    });
  });

  it("hides stale submitted field errors and shows the state error", () => {
    const filtered = termFormModel({
      fieldErrors: {
        endsAt: "Enter an end date.",
        semester: "Choose a semester.",
        startsAt: "Enter a start date.",
      },
      mode: "create",
      submittedValues: {
        endsAt: "2031-12-18",
        startsAt: "2031-08-17",
      },
      termRanges: ranges,
      values: valuesOf({ startsAt: "2031-08-17" }),
    });

    const { stateError } = termFormModel({
      fieldErrors: { state: "Choose a state." },
      mode: "create",
      termRanges: ranges,
      values: valuesOf(),
    });

    expect({
      endsAtError: filtered.endsAtError,
      semesterError: filtered.semesterError,
      startsAtError: filtered.startsAtError,
      stateError,
    }).toStrictEqual({
      endsAtError: null,
      semesterError: "Choose a semester.",
      startsAtError: "Enter a start date.",
      stateError: "Choose a state.",
    });
  });

  it("clears invalid semester and state selections and keeps valid ones", () => {
    const invalid = valuesOf({ semester: "bogus", state: "bogus" });
    const sanitized = sanitizeTermFormValues(invalid, termCreateStateOptions);

    expect(sanitized).not.toBe(invalid);
    expect(sanitized).toStrictEqual({
      endsAt: "",
      semester: "",
      startsAt: "",
      state: "",
    });

    const valid = valuesOf({ semester: "summer", state: "closed" });

    expect(sanitizeTermFormValues(valid, termCreateStateOptions)).toStrictEqual(
      {
        endsAt: "",
        semester: "summer",
        startsAt: "",
        state: "",
      }
    );
    expect(sanitizeTermFormValues(valid, termEditStateOptions)).toBe(valid);
  });

  it("uses the create submit label", () => {
    expect(termCreateSubmitLabel(false)).toBe("Create term");
    expect(termCreateSubmitLabel(true)).toBe("Creating term…");
  });
});

describe("the term detail presentation", () => {
  it("initializes the edit form from the loaded term", () => {
    expect(initialTermDetailValues(detailOf())).toStrictEqual({
      endsAt: "2026-12-20",
      semester: "first",
      startsAt: "2026-08-01",
      state: "active",
    });
    expect(initialTermDetailValues(null)).toStrictEqual({
      endsAt: "",
      semester: "first",
      startsAt: "",
      state: "",
    });
  });

  it("builds the page heading from the loaded term", () => {
    const term = detailOf();

    expect(termDetailHeading(term)).toStrictEqual({
      description: `${term.code} · ${formatDate(term.startsAt)} to ${formatDate(term.endsAt)}.`,
      pageTitle: `${term.name} · Catalyst`,
      title: term.name,
    });
    expect(termDetailHeading(null)).toStrictEqual({
      description: "Term details did not load.",
      pageTitle: "Term · Catalyst",
      title: "Term",
    });
  });

  it("builds the summary labels, badge and timestamps", () => {
    const term = detailOf();

    expect(termDetailSummary(term)).toStrictEqual({
      courseCountLabel: formatCount(term.courseCount, "course"),
      createdUpdatedLabel: `Created ${formatDateTime(term.createdAt)}. Updated ${formatDateTime(term.updatedAt)}.`,
      sectionCountLabel: formatCount(term.sectionCount, "section"),
      status: { label: "Active", tone: "success" },
      studentCountLabel: formatCount(term.studentCount, "student"),
    });
    expect(
      termDetailSummary(detailOf({ archived: true })).status
    ).toStrictEqual({
      label: "Archived",
      tone: "neutral",
    });
    expect(
      termDetailSummary(detailOf({ state: "planned" })).status
    ).toStrictEqual({
      label: "Planned",
      tone: "attention",
    });
  });

  it("builds the archive and restore confirmation props", () => {
    expect(termArchiveConfirmation(false)).toStrictEqual({
      action: "?/archive",
      description: "The term leaves active lists. You can restore it later.",
      label: "Archive term",
      reasonLabel: "Reason",
      reasonRequired: true,
      submitLabel: "Archive term",
      title: "Archive this term?",
      variant: "destructive",
    });
    expect(termArchiveConfirmation(true)).toStrictEqual({
      action: "?/restore",
      description: "The term returns to active lists.",
      label: "Restore term",
      reasonLabel: "Reason",
      reasonRequired: false,
      submitLabel: "Restore term",
      title: "Restore this term?",
      variant: "default",
    });
  });

  it("uses the update and state submit labels", () => {
    expect(termUpdateSubmitLabel(false)).toBe("Save term");
    expect(termUpdateSubmitLabel(true)).toBe("Saving term…");
    expect(termStateSubmitLabel(false)).toBe("Set state");
    expect(termStateSubmitLabel(true)).toBe("Setting state…");
  });
});
