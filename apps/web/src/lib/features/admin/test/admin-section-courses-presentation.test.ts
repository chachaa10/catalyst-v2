import { describe, expect, it } from "vite-plus/test";

import {
  initialBulkReassignValues,
  initialSectionCourseCreateValues,
  initialSectionCourseDetailValues,
  sectionCourseArchiveConfirmation,
  sectionCourseBulkErrors,
  sectionCourseBulkSubmitLabel,
  sectionCourseCreateSubmitLabel,
  sectionCourseDetailHeading,
  sectionCourseDetailStudentCell,
  sectionCourseDetailStudentColumns,
  sectionCourseDetailSummary,
  sectionCourseListCell,
  sectionCourseListColumns,
  sectionCourseListResultLabel,
  sectionCourseReassignSubmitLabel,
} from "@/lib/features/admin/section-courses-presentation";
import type {
  SectionCourseDetailFact,
  SectionCourseListRow,
} from "@/lib/features/admin/section-courses-presentation";

const courseOf: (
  overrides?: Partial<SectionCourseListRow>
) => SectionCourseListRow = (overrides = {}) => ({
  adviserId: "adviser-1",
  adviserName: "Ada Lovelace",
  archived: false,
  courseCode: "OJT 101",
  courseName: "On-the-Job Training",
  id: "section-course-1",
  programCode: "BSCE",
  sectionCode: "BSCE3A",
  sectionId: "section-1",
  studentCount: 10,
  termCode: "2026-1st",
  ...overrides,
});

const detailOf: (
  overrides?: Partial<SectionCourseDetailFact>
) => SectionCourseDetailFact = (overrides = {}) => ({
  ...courseOf(),
  students: [{ name: "Mika Reyes", studentId: "2026-0001" }],
  ...overrides,
});

describe("the section course list presentation", () => {
  it("defines the section course columns in order with their display values", () => {
    const course = courseOf();

    expect(
      sectionCourseListColumns.map((column) => ({
        align: column.align,
        id: column.id,
        label: column.label,
        value: column.value(course),
      }))
    ).toStrictEqual([
      {
        align: undefined,
        id: "section",
        label: "Section",
        value: "BSCE3A",
      },
      {
        align: undefined,
        id: "course",
        label: "Course",
        value: "On-the-Job Training (OJT 101)",
      },
      {
        align: undefined,
        id: "program",
        label: "Program",
        value: "BSCE",
      },
      {
        align: undefined,
        id: "term",
        label: "Term",
        value: "2026-1st",
      },
      {
        align: undefined,
        id: "adviser",
        label: "Adviser",
        value: "Ada Lovelace",
      },
      {
        align: undefined,
        id: "status",
        label: "Status",
        value: "Active",
      },
      {
        align: "right",
        id: "students",
        label: "Students",
        value: 10,
      },
    ]);
    expect(
      sectionCourseListColumns
        .find((column) => column.id === "status")
        ?.value(courseOf({ archived: true }))
    ).toBe("Archived");
  });

  it("maps each section course cell to its display kind", () => {
    const course = courseOf();

    expect([
      sectionCourseListCell(course, "section"),
      sectionCourseListCell(course, "course"),
      sectionCourseListCell(course, "program"),
      sectionCourseListCell(course, "term"),
      sectionCourseListCell(course, "adviser"),
      sectionCourseListCell(course, "status"),
      sectionCourseListCell(course, "students"),
      sectionCourseListCell(course, "unknown"),
    ]).toStrictEqual([
      {
        href: "/admin/section-courses/section-course-1",
        kind: "link",
        text: "BSCE3A",
      },
      { kind: "text", text: "On-the-Job Training (OJT 101)" },
      { kind: "text", text: "BSCE" },
      { kind: "text", text: "2026-1st" },
      { kind: "text", text: "Ada Lovelace" },
      { kind: "badge", label: "Active", tone: "success" },
      { kind: "numeric", text: "10 students" },
      { kind: "none" },
    ]);
    expect(
      sectionCourseListCell(courseOf({ archived: true }), "status")
    ).toStrictEqual({
      kind: "badge",
      label: "Archived",
      tone: "neutral",
    });
  });

  it("labels the filtered section course count", () => {
    expect(sectionCourseListResultLabel(1)).toBe("1 section course matches.");
    expect(sectionCourseListResultLabel(3)).toBe("3 section courses match.");
  });
});

describe("the section course forms", () => {
  it("starts bulk reassign with the first adviser option", () => {
    expect(
      initialBulkReassignValues([
        { label: "Ada (ada@example.com)", value: "adviser-1" },
        { label: "Grace (grace@example.com)", value: "adviser-2" },
      ])
    ).toStrictEqual({ adviserId: "adviser-1" });
    expect(initialBulkReassignValues([])).toStrictEqual({ adviserId: "" });
  });

  it("maps the bulk reassign field errors", () => {
    expect(
      sectionCourseBulkErrors({
        fieldErrors: {
          adviserId: "Choose an adviser.",
          ids: "Choose at least one section course.",
          reason: "Keep the reason shorter.",
        },
        error: "Choose an adviser.",
      })
    ).toStrictEqual({
      adviserId: "Choose an adviser.",
      ids: "Choose at least one section course.",
      reason: "Keep the reason shorter.",
    });
    expect(sectionCourseBulkErrors(null)).toStrictEqual({
      adviserId: undefined,
      ids: undefined,
      reason: undefined,
    });
    expect(
      sectionCourseBulkErrors({ error: "Choose an adviser." })
    ).toStrictEqual({
      adviserId: undefined,
      ids: undefined,
      reason: undefined,
    });
  });

  it("starts the create form with the first option in each list", () => {
    expect(
      initialSectionCourseCreateValues({
        advisers: [{ label: "Ada", value: "adviser-1" }],
        courses: [{ label: "OJT 101", value: "OJT 101" }],
        sections: [{ label: "BSCE3A", value: "section-1" }],
      })
    ).toStrictEqual({
      adviserId: "adviser-1",
      courseCode: "OJT 101",
      sectionId: "section-1",
    });
    expect(
      initialSectionCourseCreateValues({
        advisers: [],
        courses: [],
        sections: [],
      })
    ).toStrictEqual({
      adviserId: "",
      courseCode: "",
      sectionId: "",
    });
  });

  it("uses the bulk, create and reassign submit labels", () => {
    expect({
      bulkIdle: sectionCourseBulkSubmitLabel(false),
      bulkPending: sectionCourseBulkSubmitLabel(true),
      createIdle: sectionCourseCreateSubmitLabel(false),
      createPending: sectionCourseCreateSubmitLabel(true),
      reassignIdle: sectionCourseReassignSubmitLabel(false),
      reassignPending: sectionCourseReassignSubmitLabel(true),
    }).toStrictEqual({
      bulkIdle: "Reassign selected advisers",
      bulkPending: "Reassigning advisers…",
      createIdle: "Create section course",
      createPending: "Creating section course…",
      reassignIdle: "Reassign adviser",
      reassignPending: "Reassigning adviser…",
    });
  });
});

describe("the section course detail presentation", () => {
  it("builds the heading and section link from the loaded course", () => {
    const course = detailOf();

    expect(sectionCourseDetailHeading(course)).toStrictEqual({
      description: "On-the-Job Training (OJT 101) · BSCE · 2026-1st.",
      pageTitle: "BSCE3A · OJT 101 · Catalyst",
      sectionHref: "/admin/sections/section-1",
      title: "BSCE3A",
    });
    expect(sectionCourseDetailHeading(null)).toStrictEqual({
      description: "Section course details did not load.",
      pageTitle: "Section course · Catalyst",
      sectionHref: null,
      title: "Section course",
    });
  });

  it("initializes the reassign adviser from the loaded course", () => {
    expect(initialSectionCourseDetailValues(detailOf())).toStrictEqual({
      adviserId: "adviser-1",
    });
    expect(initialSectionCourseDetailValues(null)).toStrictEqual({
      adviserId: "",
    });
  });

  it("builds the summary badge, adviser label and count label", () => {
    expect(sectionCourseDetailSummary(detailOf())).toStrictEqual({
      adviserLabel: "Adviser Ada Lovelace",
      status: { label: "Active", tone: "success" },
      studentCountLabel: "10 students",
    });
    expect(
      sectionCourseDetailSummary(detailOf({ archived: true })).status
    ).toStrictEqual({
      label: "Archived",
      tone: "neutral",
    });
  });

  it("defines the student columns and cells", () => {
    const student = { name: "Mika Reyes", studentId: "2026-0001" };

    expect(
      sectionCourseDetailStudentColumns.map((column) => ({
        id: column.id,
        label: column.label,
        value: column.value(student),
      }))
    ).toStrictEqual([
      { id: "name", label: "Name", value: "Mika Reyes" },
      { id: "studentId", label: "Student ID", value: "2026-0001" },
    ]);
    expect(
      sectionCourseDetailStudentColumns
        .find((column) => column.id === "studentId")
        ?.value({ name: "Mika Reyes", studentId: "" })
    ).toBe("Not set");
    expect([
      sectionCourseDetailStudentCell(student, "name"),
      sectionCourseDetailStudentCell(student, "studentId"),
      sectionCourseDetailStudentCell(
        { name: "Mika Reyes", studentId: "" },
        "studentId"
      ),
      sectionCourseDetailStudentCell(student, "unknown"),
    ]).toStrictEqual([
      { kind: "strong", text: "Mika Reyes" },
      { kind: "numeric", text: "2026-0001" },
      { kind: "numeric", text: "Not set" },
      { kind: "none" },
    ]);
  });

  it("builds the archive and restore confirmation props", () => {
    expect(sectionCourseArchiveConfirmation(false)).toStrictEqual({
      action: "?/archive",
      description: "The section course will be hidden from active lists.",
      label: "Archive section course",
      reasonLabel: "Reason",
      reasonRequired: true,
      submitLabel: "Archive section course",
      title: "Archive this section course?",
      variant: "destructive",
    });
    expect(sectionCourseArchiveConfirmation(true)).toStrictEqual({
      action: "?/restore",
      description: "The section course will return to active lists.",
      label: "Restore section course",
      reasonLabel: "Reason",
      reasonRequired: false,
      submitLabel: "Restore section course",
      title: "Restore this section course?",
      variant: "default",
    });
  });
});
