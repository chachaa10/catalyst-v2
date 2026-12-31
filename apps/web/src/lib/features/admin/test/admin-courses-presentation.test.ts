import { describe, expect, it } from "vite-plus/test";

import {
  courseCell,
  courseColumns,
  courseEditButtonId,
  courseEditorView,
  courseSettingsOutcome,
  courseSettingsSubmitLabel,
} from "@/lib/features/admin/courses-presentation";
import type { CourseListRow } from "@/lib/features/admin/courses-presentation";

const courseOf: (overrides?: Partial<CourseListRow>) => CourseListRow = (
  overrides = {}
) => ({
  id: "bsce",
  livePlacementCount: 4,
  name: "Civil Engineering",
  ojtStartYear: 3,
  requiredHours: 300,
  sectionCount: 2,
  studentCount: 12,
  ...overrides,
});

describe("the course table presentation", () => {
  it("defines the course columns in order with their display values", () => {
    const course = courseOf();

    expect(
      courseColumns.map((column) => ({
        align: column.align,
        fixed: column.fixed,
        id: column.id,
        label: column.label,
        sortable: column.sortable,
        value: column.value(course),
      }))
    ).toStrictEqual([
      {
        align: undefined,
        fixed: true,
        id: "course",
        label: "Course",
        sortable: undefined,
        value: "Civil Engineering bsce",
      },
      {
        align: "right",
        fixed: undefined,
        id: "sections",
        label: "Sections",
        sortable: undefined,
        value: 2,
      },
      {
        align: "right",
        fixed: undefined,
        id: "students",
        label: "Students",
        sortable: undefined,
        value: 12,
      },
      {
        align: "right",
        fixed: undefined,
        id: "livePlacements",
        label: "Placements",
        sortable: undefined,
        value: 4,
      },
      {
        align: "right",
        fixed: undefined,
        id: "requiredHours",
        label: "Hours",
        sortable: undefined,
        value: 300,
      },
      {
        align: "right",
        fixed: undefined,
        id: "ojtStart",
        label: "OJT start",
        sortable: undefined,
        value: "Year 3",
      },
      {
        align: "right",
        fixed: true,
        id: "edit",
        label: "Edit",
        sortable: false,
        value: "",
      },
    ]);
  });

  it("renders absent numeric course values as empty column values", () => {
    const course = courseOf({
      livePlacementCount: null,
      ojtStartYear: null,
      requiredHours: null,
      sectionCount: null,
      studentCount: null,
    });

    expect(courseColumns.map((column) => column.value(course))).toStrictEqual([
      "Civil Engineering bsce",
      "",
      "",
      "",
      "",
      "",
      "",
    ]);
  });

  it("maps each course cell to its display kind", () => {
    const course = courseOf();

    expect([
      courseCell(course, "course"),
      courseCell(course, "sections"),
      courseCell(course, "students"),
      courseCell(course, "livePlacements"),
      courseCell(course, "requiredHours"),
      courseCell(course, "ojtStart"),
      courseCell(course, "edit"),
      courseCell(course, "unknown"),
    ]).toStrictEqual([
      {
        id: "bsce",
        kind: "course",
        name: "Civil Engineering",
      },
      { kind: "numeric", text: "2" },
      { kind: "numeric", text: "12" },
      { kind: "numeric", text: "4" },
      { kind: "numeric", text: "300" },
      { kind: "numeric", text: "Year 3" },
      {
        ariaLabel: "Edit Civil Engineering",
        buttonId: "edit-bsce",
        kind: "edit",
        label: "Edit",
      },
      { kind: "none" },
    ]);
  });

  it("shows a muted dash for absent course cell values", () => {
    const course = courseOf({
      livePlacementCount: null,
      ojtStartYear: null,
      requiredHours: null,
      sectionCount: null,
      studentCount: null,
    });

    expect([
      courseCell(course, "sections"),
      courseCell(course, "students"),
      courseCell(course, "livePlacements"),
      courseCell(course, "requiredHours"),
      courseCell(course, "ojtStart"),
    ]).toStrictEqual([
      { kind: "muted", text: "—" },
      { kind: "muted", text: "—" },
      { kind: "muted", text: "—" },
      { kind: "muted", text: "—" },
      { kind: "muted", text: "—" },
    ]);
  });

  it("builds the edit control id from the course id", () => {
    expect(courseEditButtonId("bsce")).toBe("edit-bsce");
  });
});

describe("the course settings editor presentation", () => {
  it("builds the dialog title, description and field values", () => {
    const edition = courseEditorView({
      course: courseOf(),
      errorCourseId: null,
      formError: undefined,
    });

    expect(edition).toStrictEqual({
      description: "Required OJT hours and start year for BSCE",
      error: undefined,
      focusTargetId: "edit-bsce",
      id: "bsce",
      ojtStartYearId: "ojt-start-year-bsce",
      ojtStartYearValue: "3",
      requiredHoursId: "required-hours-bsce",
      requiredHoursValue: "300",
      title: "Edit Civil Engineering",
    });
  });

  it("leaves absent course settings fields empty", () => {
    const edition = courseEditorView({
      course: courseOf({ ojtStartYear: null, requiredHours: null }),
      errorCourseId: null,
      formError: undefined,
    });

    expect(edition.ojtStartYearValue).toBe("");
    expect(edition.requiredHoursValue).toBe("");
  });

  it("shows the form error only for the course that failed", () => {
    expect(
      courseEditorView({
        course: courseOf(),
        errorCourseId: "bsce",
        formError: "Enter a whole number.",
      }).error
    ).toBe("Enter a whole number.");
    expect(
      courseEditorView({
        course: courseOf(),
        errorCourseId: "bsit",
        formError: "Enter a whole number.",
      }).error
    ).toBeUndefined();
  });

  it("classifies the save outcome and keeps the submit label pending", () => {
    expect({
      error: courseSettingsOutcome("error"),
      failure: courseSettingsOutcome("failure"),
      redirect: courseSettingsOutcome("redirect"),
      success: courseSettingsOutcome("success"),
    }).toStrictEqual({
      error: "other",
      failure: "failure",
      redirect: "saved",
      success: "saved",
    });
    expect({
      idle: courseSettingsSubmitLabel(false),
      pending: courseSettingsSubmitLabel(true),
    }).toStrictEqual({ idle: "Save changes", pending: "Saving…" });
  });
});
