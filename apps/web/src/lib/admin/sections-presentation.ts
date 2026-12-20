import { sectionCodeFor } from "@catalyst-v2/core/academics-client";

import type { StatusTone } from "#lib/components/app/types.ts";

import { formatCount, matchCount } from "./format.ts";

export interface SectionOption {
  label: string;
  value: string;
}

export const sectionArchiveOptions: readonly SectionOption[] = [
  { label: "Not archived", value: "" },
  { label: "Archived", value: "archived" },
  { label: "All", value: "all" },
];

export interface SectionListRow {
  archived: boolean;
  code: string;
  courseCount: number;
  id: string;
  programCode: string;
  programName: string;
  studentCount: number;
  termCode: string;
  termId: string;
}

export interface SectionDetailCourseRow {
  adviserId: string;
  adviserName: string;
  archived: boolean;
  courseCode: string;
  courseName: string;
  id: string;
  sectionCode: string;
  sectionId: string;
  studentCount: number;
}

export interface SectionStudentRow {
  name: string;
  studentId: string;
}

export interface SectionDetailFact extends SectionListRow {
  courses: SectionDetailCourseRow[];
  students: SectionStudentRow[];
}

export interface SectionTableColumn<Row> {
  align?: "right";
  id: string;
  label: string;
  value: (row: Row) => string | number;
}

export interface SectionStatusBadge {
  label: string;
  tone: StatusTone;
}

export const sectionStatusBadge = (archived: boolean) =>
  (archived
    ? { label: "Archived", tone: "neutral" }
    : { label: "Active", tone: "success" }) satisfies SectionStatusBadge;

export const sectionListColumns: readonly SectionTableColumn<SectionListRow>[] =
  [
    { id: "section", label: "Section", value: (section) => section.code },
    {
      id: "program",
      label: "Program",
      value: (section) => `${section.programName} · ${section.programCode}`,
    },
    { id: "term", label: "Term", value: (section) => section.termCode },
    {
      id: "status",
      label: "Status",
      value: (section) => sectionStatusBadge(section.archived).label,
    },
    {
      align: "right",
      id: "courses",
      label: "Courses",
      value: (section) => section.courseCount,
    },
    {
      align: "right",
      id: "students",
      label: "Students",
      value: (section) => section.studentCount,
    },
  ];

export type SectionListCell =
  | { href: string; kind: "link"; text: string }
  | { kind: "badge"; label: string; tone: StatusTone }
  | { kind: "none" }
  | { kind: "numeric"; text: string }
  | { kind: "text"; text: string };

export const sectionListCell = (section: SectionListRow, columnId: string) => {
  switch (columnId) {
    case "section": {
      return {
        href: `/admin/sections/${section.id}`,
        kind: "link",
        text: section.code,
      } satisfies SectionListCell;
    }

    case "program": {
      return {
        kind: "text",
        text: `${section.programName} · ${section.programCode}`,
      } satisfies SectionListCell;
    }

    case "term": {
      return { kind: "text", text: section.termCode } satisfies SectionListCell;
    }

    case "status": {
      const badge = sectionStatusBadge(section.archived);

      return {
        kind: "badge",
        label: badge.label,
        tone: badge.tone,
      } satisfies SectionListCell;
    }

    case "courses": {
      return {
        kind: "numeric",
        text: formatCount(section.courseCount, "course"),
      } satisfies SectionListCell;
    }

    case "students": {
      return {
        kind: "numeric",
        text: formatCount(section.studentCount, "student"),
      } satisfies SectionListCell;
    }

    default: {
      return { kind: "none" } satisfies SectionListCell;
    }
  }
};

export interface SectionListFilterValues {
  programCode: string;
  termCode: string;
}

export interface SectionFilterOptions {
  programOptions: readonly SectionOption[];
  termOptions: readonly SectionOption[];
}

export interface SectionListView extends SectionFilterOptions {
  archiveOptions: readonly SectionOption[];
  filter: SectionListFilterValues;
  hasActiveFilters: boolean;
}

export const sectionListFilterValues = (input: {
  programCode: string;
  termCode: string;
}) =>
  ({
    programCode: input.programCode,
    termCode: input.termCode,
  }) satisfies SectionListFilterValues;

export const syncSectionListFilterValues = (
  current: SectionListFilterValues,
  next: SectionListFilterValues
) =>
  current.programCode === next.programCode && current.termCode === next.termCode
    ? current
    : { ...next };

export const hasSectionListFilters = (filter: SectionListFilterValues) =>
  Boolean(filter.termCode) || Boolean(filter.programCode);

export const sectionFilterOptions = (input: {
  programs: readonly SectionOption[];
  terms: readonly SectionOption[];
}) =>
  ({
    programOptions: [{ label: "All programs", value: "" }, ...input.programs],
    termOptions: [{ label: "All terms", value: "" }, ...input.terms],
  }) satisfies SectionFilterOptions;

export const sectionListView = (input: {
  programCode: string;
  programOptions: readonly SectionOption[];
  termCode: string;
  termOptions: readonly SectionOption[];
}) => {
  const filter = sectionListFilterValues(input);

  const options = sectionFilterOptions({
    programs: input.programOptions,
    terms: input.termOptions,
  });

  const view: SectionListView = {
    archiveOptions: sectionArchiveOptions,
    filter,
    hasActiveFilters: hasSectionListFilters(filter),
    programOptions: options.programOptions,
    termOptions: options.termOptions,
  };

  return view;
};

export const sectionListResultLabel = (total: number) =>
  matchCount(total, "section");

export interface SectionLetterOption {
  label: string;
  value: string;
}

export const sectionLetterOptions: SectionLetterOption[] =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((letter) => ({
    label: letter,
    value: letter,
  }));

export interface SectionProgramOption {
  abbreviation: string;
  label: string;
  ojtStartYear: number;
  value: string;
}

export interface ExistingSectionOption {
  archived: boolean;
  code: string;
  programCode: string;
  termCode: string;
}

export interface SectionCreateModelInput {
  existingSections: readonly ExistingSectionOption[];
  programs: readonly SectionProgramOption[];
  selectedLetter: string;
  selectedProgramCode: string;
  selectedTermCode: string;
  terms: readonly SectionOption[];
}

export interface SectionCreateModel {
  codesInCombo: ReadonlySet<string>;
  duplicateMessage: string | null;
  existingHeading: string;
  existingInCombo: ExistingSectionOption[];
  firstFreeLetter: string;
  generatedCode: string;
  generatedCodeText: string;
  isDuplicate: boolean;
  nextLetter: string | null;
}

export const initialSectionCreateValues = (input: {
  programs: readonly { value: string }[];
  terms: readonly { value: string }[];
}) => ({
  programCode: input.programs[0]?.value ?? "",
  sectionLetter: "A",
  termCode: input.terms[0]?.value ?? "",
});

const firstFreeLetterFor = (
  program: SectionProgramOption,
  codesInCombo: ReadonlySet<string>
) => {
  for (const option of sectionLetterOptions) {
    const code = sectionCodeFor(
      program.abbreviation,
      program.ojtStartYear,
      option.value
    );

    if (!codesInCombo.has(code)) {
      return option.value;
    }
  }

  return "";
};

const nextLetterFor = (input: {
  codesInCombo: ReadonlySet<string>;
  firstFreeLetter: string;
  program: SectionProgramOption | undefined;
  selectedLetter: string;
}) => {
  if (
    input.program === undefined ||
    input.firstFreeLetter === "" ||
    input.selectedLetter === input.firstFreeLetter
  ) {
    return null;
  }

  const currentCode = sectionCodeFor(
    input.program.abbreviation,
    input.program.ojtStartYear,
    input.selectedLetter
  );

  return input.codesInCombo.has(currentCode) ? input.firstFreeLetter : null;
};

export const sectionLetterState = (input: {
  existingSections: readonly ExistingSectionOption[];
  programs: readonly SectionProgramOption[];
  selectedProgramCode: string;
  selectedTermCode: string;
}) => {
  const selectedProgram = input.programs.find(
    (program) => program.value === input.selectedProgramCode
  );

  const existingInCombo = input.existingSections.filter(
    (section) =>
      section.programCode === input.selectedProgramCode &&
      section.termCode === input.selectedTermCode
  );

  const codesInCombo = new Set(
    existingInCombo.map((section) => section.code.toUpperCase())
  );

  const firstFreeLetter =
    selectedProgram === undefined
      ? ""
      : firstFreeLetterFor(selectedProgram, codesInCombo);

  return {
    codesInCombo,
    firstFreeLetter,
    program: selectedProgram,
  };
};

export const sectionNextLetter = (input: {
  codesInCombo: ReadonlySet<string>;
  firstFreeLetter: string;
  program: SectionProgramOption | undefined;
  selectedLetter: string;
}) =>
  nextLetterFor({
    codesInCombo: input.codesInCombo,
    firstFreeLetter: input.firstFreeLetter,
    program: input.program,
    selectedLetter: input.selectedLetter,
  });

export const sectionCreateModel = (input: SectionCreateModelInput) => {
  const selectedTerm = input.terms.find(
    (term) => term.value === input.selectedTermCode
  );

  const letterState = sectionLetterState(input);

  const existingInCombo = input.existingSections.filter(
    (section) =>
      section.programCode === input.selectedProgramCode &&
      section.termCode === input.selectedTermCode
  );

  const selectedProgram = letterState.program;

  const generatedCode =
    selectedProgram === undefined
      ? ""
      : sectionCodeFor(
          selectedProgram.abbreviation,
          selectedProgram.ojtStartYear,
          input.selectedLetter
        );

  const isDuplicate =
    generatedCode !== "" && letterState.codesInCombo.has(generatedCode);

  const existingHeading =
    selectedProgram !== undefined && selectedTerm !== undefined
      ? `Existing sections · ${selectedProgram.label} · ${selectedTerm.label}`
      : "Existing sections";

  const model: SectionCreateModel = {
    codesInCombo: letterState.codesInCombo,
    duplicateMessage: isDuplicate
      ? `${generatedCode} already exists for this program and term. Choose another letter.`
      : null,
    existingHeading,
    existingInCombo,
    firstFreeLetter: letterState.firstFreeLetter,
    generatedCode,
    generatedCodeText:
      selectedProgram === undefined
        ? "Choose a program to preview the code."
        : generatedCode,
    isDuplicate,
    nextLetter: sectionNextLetter({
      codesInCombo: letterState.codesInCombo,
      firstFreeLetter: letterState.firstFreeLetter,
      program: selectedProgram,
      selectedLetter: input.selectedLetter,
    }),
  };

  return model;
};

export const sectionCreateSubmitLabel = (busy: boolean) =>
  busy ? "Creating section…" : "Create section";

export interface SectionDetailHeading {
  description: string;
  pageTitle: string;
  title: string;
}

export const sectionDetailHeading = (section: SectionDetailFact | null) => {
  if (section === null) {
    return {
      description: "Section details did not load.",
      pageTitle: "Section · Catalyst",
      title: "Section",
    } satisfies SectionDetailHeading;
  }

  return {
    description: `${section.programName} (${section.programCode}) · ${section.termCode}.`,
    pageTitle: `${section.code} · Catalyst`,
    title: section.code,
  } satisfies SectionDetailHeading;
};

export interface SectionDetailSummary {
  courseCountLabel: string;
  status: SectionStatusBadge;
  studentCountLabel: string;
}

export const sectionDetailSummary = (section: SectionDetailFact) =>
  ({
    courseCountLabel: formatCount(section.courseCount, "course"),
    status: sectionStatusBadge(section.archived),
    studentCountLabel: formatCount(section.studentCount, "student"),
  }) satisfies SectionDetailSummary;

export const sectionDetailCourseColumns: readonly SectionTableColumn<SectionDetailCourseRow>[] =
  [
    {
      id: "course",
      label: "Course",
      value: (course) => `${course.courseName} (${course.courseCode})`,
    },
    {
      id: "adviser",
      label: "Adviser",
      value: (course) => course.adviserName,
    },
    {
      id: "status",
      label: "Status",
      value: (course) => sectionStatusBadge(course.archived).label,
    },
    {
      align: "right",
      id: "students",
      label: "Students",
      value: (course) => course.studentCount,
    },
  ];

export type SectionDetailCell =
  | { href: string; kind: "link"; text: string }
  | { kind: "badge"; label: string; tone: StatusTone }
  | { kind: "none" }
  | { kind: "numeric"; text: string }
  | { kind: "strong"; text: string }
  | { kind: "text"; text: string };

export const sectionDetailCourseCell = (
  course: SectionDetailCourseRow,
  columnId: string
) => {
  switch (columnId) {
    case "course": {
      return {
        href: `/admin/section-courses/${course.id}`,
        kind: "link",
        text: `${course.courseName} (${course.courseCode})`,
      } satisfies SectionDetailCell;
    }

    case "adviser": {
      return {
        kind: "text",
        text: course.adviserName,
      } satisfies SectionDetailCell;
    }

    case "status": {
      const badge = sectionStatusBadge(course.archived);

      return {
        kind: "badge",
        label: badge.label,
        tone: badge.tone,
      } satisfies SectionDetailCell;
    }

    case "students": {
      return {
        kind: "numeric",
        text: formatCount(course.studentCount, "student"),
      } satisfies SectionDetailCell;
    }

    default: {
      return { kind: "none" } satisfies SectionDetailCell;
    }
  }
};

export const sectionDetailStudentColumns: readonly SectionTableColumn<SectionStudentRow>[] =
  [
    {
      id: "name",
      label: "Name",
      value: (student) => student.name,
    },
    {
      id: "studentId",
      label: "Student ID",
      value: (student) => student.studentId || "Not set",
    },
  ];

export const sectionDetailStudentCell = (
  student: SectionStudentRow,
  columnId: string
) => {
  switch (columnId) {
    case "name": {
      return { kind: "strong", text: student.name } satisfies SectionDetailCell;
    }

    case "studentId": {
      return {
        kind: "numeric",
        text: student.studentId || "Not set",
      } satisfies SectionDetailCell;
    }

    default: {
      return { kind: "none" } satisfies SectionDetailCell;
    }
  }
};

export interface SectionArchiveConfirmation {
  action: string;
  description: string;
  label: string;
  reasonLabel: string;
  reasonRequired: boolean;
  submitLabel: string;
  title: string;
  variant: "default" | "destructive";
}

export const sectionArchiveConfirmation = (archived: boolean) =>
  (archived
    ? {
        action: "?/restore",
        description: "The section will return to active lists.",
        label: "Restore section",
        reasonLabel: "Reason",
        reasonRequired: false,
        submitLabel: "Restore section",
        title: "Restore this section?",
        variant: "default",
      }
    : {
        action: "?/archive",
        description: "The section will be hidden from active lists.",
        label: "Archive section",
        reasonLabel: "Reason",
        reasonRequired: true,
        submitLabel: "Archive section",
        title: "Archive this section?",
        variant: "destructive",
      }) satisfies SectionArchiveConfirmation;

export const sectionUpdateSubmitLabel = (busy: boolean) =>
  busy ? "Saving section…" : "Save section";
