import { describe, expect, it } from "vite-plus/test";

import {
  initialSectionCreateValues,
  sectionArchiveConfirmation,
  sectionArchiveOptions,
  sectionCreateModel,
  sectionCreateSubmitLabel,
  sectionDetailCourseCell,
  sectionDetailCourseColumns,
  sectionDetailHeading,
  sectionDetailStudentCell,
  sectionDetailStudentColumns,
  sectionDetailSummary,
  sectionFilterOptions,
  sectionLetterOptions,
  sectionListCell,
  sectionListColumns,
  sectionListFilterValues,
  sectionLetterState,
  sectionListResultLabel,
  sectionListView,
  sectionNextLetter,
  sectionUpdateSubmitLabel,
  syncSectionListFilterValues,
} from "@/lib/features/admin/sections-presentation";
import type {
  SectionCreateModelInput,
  SectionDetailCourseRow,
  SectionDetailFact,
  SectionListRow,
} from "@/lib/features/admin/sections-presentation";

const sectionOf: (overrides?: Partial<SectionListRow>) => SectionListRow = (
  overrides = {}
) => ({
  archived: false,
  code: "BSCE3A",
  courseCount: 2,
  id: "section-1",
  programCode: "BSCE",
  programName: "Civil Engineering",
  studentCount: 10,
  termCode: "2026-2027-1st",
  termId: "term-1",
  ...overrides,
});

const detailCourseOf: (
  overrides?: Partial<SectionDetailCourseRow>
) => SectionDetailCourseRow = (overrides = {}) => ({
  adviserId: "adviser-1",
  adviserName: "Ada Lovelace",
  archived: false,
  courseCode: "OJT 101",
  courseName: "On-the-Job Training",
  id: "section-course-1",
  sectionCode: "BSCE3A",
  sectionId: "section-1",
  studentCount: 10,
  ...overrides,
});

const detailOf: (
  overrides?: Partial<SectionDetailFact>
) => SectionDetailFact = (overrides = {}) => ({
  ...sectionOf(),
  courses: [detailCourseOf()],
  students: [{ name: "Mika Reyes", studentId: "2026-0001" }],
  ...overrides,
});

const createInputOf: (
  overrides?: Partial<SectionCreateModelInput>
) => SectionCreateModelInput = (overrides = {}) => ({
  existingSections: [
    {
      archived: false,
      code: "BSCE3A",
      programCode: "BSCE",
      termCode: "2026-1st",
    },
    {
      archived: true,
      code: "BSCE3C",
      programCode: "BSCE",
      termCode: "2026-1st",
    },
    {
      archived: false,
      code: "BSIT3A",
      programCode: "BSIT",
      termCode: "2026-1st",
    },
  ],
  programs: [
    {
      abbreviation: "BSCE",
      label: "Civil Engineering (BSCE)",
      ojtStartYear: 3,
      value: "BSCE",
    },
    {
      abbreviation: "BSIT",
      label: "Information Technology (BSIT)",
      ojtStartYear: 3,
      value: "BSIT",
    },
  ],
  selectedLetter: "A",
  selectedProgramCode: "BSCE",
  selectedTermCode: "2026-1st",
  terms: [{ label: "2026 A.Y. First Semester (2026-1st)", value: "2026-1st" }],
  ...overrides,
});

describe("the section list presentation", () => {
  it("exposes the archive options and filter values", () => {
    expect(sectionArchiveOptions).toStrictEqual([
      { label: "Not archived", value: "" },
      { label: "Archived", value: "archived" },
      { label: "All", value: "all" },
    ]);

    const filter = sectionListFilterValues({
      programCode: "BSCE",
      termCode: "2026-1st",
    });

    expect(filter).toStrictEqual({ programCode: "BSCE", termCode: "2026-1st" });
    expect(syncSectionListFilterValues(filter, filter)).toBe(filter);

    const changed = syncSectionListFilterValues(filter, {
      programCode: "",
      termCode: "2026-2nd",
    });

    expect(changed).not.toBe(filter);
    expect(changed).toStrictEqual({ programCode: "", termCode: "2026-2nd" });
  });

  it("builds the filter options with an all option first", () => {
    expect(
      sectionFilterOptions({
        programs: [{ label: "Civil Engineering (BSCE)", value: "BSCE" }],
        terms: [
          { label: "2026 A.Y. First Semester (2026-1st)", value: "2026-1st" },
        ],
      })
    ).toStrictEqual({
      programOptions: [
        { label: "All programs", value: "" },
        { label: "Civil Engineering (BSCE)", value: "BSCE" },
      ],
      termOptions: [
        { label: "All terms", value: "" },
        { label: "2026 A.Y. First Semester (2026-1st)", value: "2026-1st" },
      ],
    });
  });

  it("builds the list view active filter flag and options", () => {
    const empty = sectionListView({
      programCode: "",
      programOptions: [],
      termCode: "",
      termOptions: [],
    });

    expect(empty.hasActiveFilters).toBeFalsy();
    expect(empty.archiveOptions).toBe(sectionArchiveOptions);

    const active = sectionListView({
      programCode: "BSCE",
      programOptions: [],
      termCode: "",
      termOptions: [],
    });

    expect(active.hasActiveFilters).toBeTruthy();
    expect(active.filter).toStrictEqual({
      programCode: "BSCE",
      termCode: "",
    });
  });

  it("labels the filtered section count", () => {
    expect(sectionListResultLabel(1)).toBe("1 section matches.");
    expect(sectionListResultLabel(4)).toBe("4 sections match.");
  });

  it("defines the section columns in order with their display values", () => {
    const section = sectionOf();

    expect(
      sectionListColumns.map((column) => ({
        align: column.align,
        id: column.id,
        label: column.label,
        value: column.value(section),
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
        id: "program",
        label: "Program",
        value: "Civil Engineering · BSCE",
      },
      {
        align: undefined,
        id: "term",
        label: "Term",
        value: "2026-2027-1st",
      },
      {
        align: undefined,
        id: "status",
        label: "Status",
        value: "Active",
      },
      {
        align: "right",
        id: "courses",
        label: "Courses",
        value: 2,
      },
      {
        align: "right",
        id: "students",
        label: "Students",
        value: 10,
      },
    ]);
    expect(
      sectionListColumns
        .find((column) => column.id === "status")
        ?.value(sectionOf({ archived: true }))
    ).toBe("Archived");
  });

  it("maps each section cell to its display kind", () => {
    const section = sectionOf();

    expect([
      sectionListCell(section, "section"),
      sectionListCell(section, "program"),
      sectionListCell(section, "term"),
      sectionListCell(section, "status"),
      sectionListCell(section, "courses"),
      sectionListCell(section, "students"),
      sectionListCell(section, "unknown"),
    ]).toStrictEqual([
      {
        href: "/admin/sections/section-1",
        kind: "link",
        text: "BSCE3A",
      },
      { kind: "text", text: "Civil Engineering · BSCE" },
      { kind: "text", text: "2026-2027-1st" },
      {
        kind: "badge",
        label: "Active",
        tone: "success",
      },
      { kind: "numeric", text: "2 courses" },
      { kind: "numeric", text: "10 students" },
      { kind: "none" },
    ]);
    expect(
      sectionListCell(sectionOf({ archived: true }), "status")
    ).toStrictEqual({
      kind: "badge",
      label: "Archived",
      tone: "neutral",
    });
  });
});

describe("the section create form model", () => {
  it("initializes the first program and term with letter A", () => {
    expect(
      initialSectionCreateValues({
        programs: [{ value: "BSCE" }, { value: "BSIT" }],
        terms: [{ value: "2026-1st" }],
      })
    ).toStrictEqual({
      programCode: "BSCE",
      sectionLetter: "A",
      termCode: "2026-1st",
    });
    expect(
      initialSectionCreateValues({ programs: [], terms: [] })
    ).toStrictEqual({
      programCode: "",
      sectionLetter: "A",
      termCode: "",
    });
  });

  it("lists every section letter option in order", () => {
    expect(sectionLetterOptions).toStrictEqual(
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((letter) => ({
        label: letter,
        value: letter,
      }))
    );
  });

  it("filters existing sections for the chosen program and term", () => {
    const model = sectionCreateModel(createInputOf());

    expect(model.existingInCombo).toStrictEqual([
      {
        archived: false,
        code: "BSCE3A",
        programCode: "BSCE",
        termCode: "2026-1st",
      },
      {
        archived: true,
        code: "BSCE3C",
        programCode: "BSCE",
        termCode: "2026-1st",
      },
    ]);
    expect(model.existingHeading).toBe(
      "Existing sections · Civil Engineering (BSCE) · 2026 A.Y. First Semester (2026-1st)"
    );
  });

  it("uses the plain heading without a selected program or term", () => {
    expect(
      sectionCreateModel(
        createInputOf({ selectedProgramCode: "", selectedTermCode: "" })
      ).existingHeading
    ).toBe("Existing sections");
    expect(
      sectionCreateModel(
        createInputOf({ selectedProgramCode: "BSCE", selectedTermCode: "" })
      ).existingHeading
    ).toBe("Existing sections");
  });

  it("generates the section code and detects duplicates in the combo", () => {
    const duplicate = sectionCreateModel(createInputOf());

    expect({
      duplicateMessage: duplicate.duplicateMessage,
      firstFreeLetter: duplicate.firstFreeLetter,
      generatedCode: duplicate.generatedCode,
      generatedCodeText: duplicate.generatedCodeText,
      isDuplicate: duplicate.isDuplicate,
    }).toStrictEqual({
      duplicateMessage:
        "BSCE3A already exists for this program and term. Choose another letter.",
      firstFreeLetter: "B",
      generatedCode: "BSCE3A",
      generatedCodeText: "BSCE3A",
      isDuplicate: true,
    });

    const unique = sectionCreateModel(createInputOf({ selectedLetter: "B" }));

    expect({
      duplicateMessage: unique.duplicateMessage,
      generatedCode: unique.generatedCode,
      isDuplicate: unique.isDuplicate,
    }).toStrictEqual({
      duplicateMessage: null,
      generatedCode: "BSCE3B",
      isDuplicate: false,
    });
  });

  it("prompts for a program when none is selected", () => {
    const model = sectionCreateModel(
      createInputOf({ selectedProgramCode: "" })
    );

    expect(model.generatedCode).toBe("");
    expect(model.generatedCodeText).toBe(
      "Choose a program to preview the code."
    );
    expect(model.firstFreeLetter).toBe("");
    expect(model.isDuplicate).toBeFalsy();
  });

  it("moves to the first free letter only when the current letter is taken", () => {
    expect(sectionCreateModel(createInputOf()).nextLetter).toBe("B");
    expect(
      sectionCreateModel(createInputOf({ selectedLetter: "B" })).nextLetter
    ).toBeNull();
    expect(
      sectionCreateModel(createInputOf({ selectedLetter: "" })).nextLetter
    ).toBeNull();
    expect(
      sectionCreateModel(
        createInputOf({ selectedProgramCode: "", selectedLetter: "A" })
      ).nextLetter
    ).toBeNull();
  });

  it("exposes the letter state and next free letter sync", () => {
    const input = createInputOf();
    const state = sectionLetterState(input);

    expect({
      codes: [...state.codesInCombo],
      firstFreeLetter: state.firstFreeLetter,
      program: state.program?.value,
    }).toStrictEqual({
      codes: ["BSCE3A", "BSCE3C"],
      firstFreeLetter: "B",
      program: "BSCE",
    });
    expect(
      sectionNextLetter({
        codesInCombo: state.codesInCombo,
        firstFreeLetter: state.firstFreeLetter,
        program: state.program,
        selectedLetter: "A",
      })
    ).toBe("B");
    expect(
      sectionNextLetter({
        codesInCombo: state.codesInCombo,
        firstFreeLetter: state.firstFreeLetter,
        program: state.program,
        selectedLetter: "B",
      })
    ).toBeNull();
  });

  it("uses the create submit label", () => {
    expect(sectionCreateSubmitLabel(false)).toBe("Create section");
    expect(sectionCreateSubmitLabel(true)).toBe("Creating section…");
  });
});

describe("the section detail presentation", () => {
  it("builds the heading from the loaded section", () => {
    const section = detailOf();

    expect(sectionDetailHeading(section)).toStrictEqual({
      description: "Civil Engineering (BSCE) · 2026-2027-1st.",
      pageTitle: "BSCE3A · Catalyst",
      title: "BSCE3A",
    });
    expect(sectionDetailHeading(null)).toStrictEqual({
      description: "Section details did not load.",
      pageTitle: "Section · Catalyst",
      title: "Section",
    });
  });

  it("builds the summary badge and count labels", () => {
    expect(sectionDetailSummary(detailOf())).toStrictEqual({
      courseCountLabel: "2 courses",
      status: { label: "Active", tone: "success" },
      studentCountLabel: "10 students",
    });
    expect(
      sectionDetailSummary(detailOf({ archived: true })).status
    ).toStrictEqual({
      label: "Archived",
      tone: "neutral",
    });
  });

  it("defines the section course columns and cells", () => {
    const course = detailCourseOf();
    const archivedCourse = { ...course, archived: true };

    expect(
      sectionDetailCourseColumns.map((column) => ({
        align: column.align,
        id: column.id,
        label: column.label,
        value: column.value(course),
      }))
    ).toStrictEqual([
      {
        align: undefined,
        id: "course",
        label: "Course",
        value: "On-the-Job Training (OJT 101)",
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
    expect([
      sectionDetailCourseCell(course, "course"),
      sectionDetailCourseCell(course, "adviser"),
      sectionDetailCourseCell(course, "status"),
      sectionDetailCourseCell(course, "students"),
      sectionDetailCourseCell(archivedCourse, "status"),
      sectionDetailCourseCell(course, "unknown"),
    ]).toStrictEqual([
      {
        href: "/admin/section-courses/section-course-1",
        kind: "link",
        text: "On-the-Job Training (OJT 101)",
      },
      { kind: "text", text: "Ada Lovelace" },
      { kind: "badge", label: "Active", tone: "success" },
      { kind: "numeric", text: "10 students" },
      { kind: "badge", label: "Archived", tone: "neutral" },
      { kind: "none" },
    ]);
  });

  it("defines the student columns and cells", () => {
    const student = { name: "Mika Reyes", studentId: "2026-0001" };

    expect(
      sectionDetailStudentColumns.map((column) => ({
        id: column.id,
        label: column.label,
        value: column.value(student),
      }))
    ).toStrictEqual([
      { id: "name", label: "Name", value: "Mika Reyes" },
      { id: "studentId", label: "Student ID", value: "2026-0001" },
    ]);
    expect(
      sectionDetailStudentColumns
        .find((column) => column.id === "studentId")
        ?.value({
          name: "Mika Reyes",
          studentId: "",
        })
    ).toBe("Not set");
    expect([
      sectionDetailStudentCell(student, "name"),
      sectionDetailStudentCell(student, "studentId"),
      sectionDetailStudentCell(
        { name: "Mika Reyes", studentId: "" },
        "studentId"
      ),
      sectionDetailStudentCell(student, "unknown"),
    ]).toStrictEqual([
      { kind: "strong", text: "Mika Reyes" },
      { kind: "numeric", text: "2026-0001" },
      { kind: "numeric", text: "Not set" },
      { kind: "none" },
    ]);
  });

  it("builds the archive and restore confirmation props", () => {
    expect(sectionArchiveConfirmation(false)).toStrictEqual({
      action: "?/archive",
      description: "The section will be hidden from active lists.",
      label: "Archive section",
      reasonLabel: "Reason",
      reasonRequired: true,
      submitLabel: "Archive section",
      title: "Archive this section?",
      variant: "destructive",
    });
    expect(sectionArchiveConfirmation(true)).toStrictEqual({
      action: "?/restore",
      description: "The section will return to active lists.",
      label: "Restore section",
      reasonLabel: "Reason",
      reasonRequired: false,
      submitLabel: "Restore section",
      title: "Restore this section?",
      variant: "default",
    });
  });

  it("uses the update submit label", () => {
    expect(sectionUpdateSubmitLabel(false)).toBe("Save section");
    expect(sectionUpdateSubmitLabel(true)).toBe("Saving section…");
  });
});
