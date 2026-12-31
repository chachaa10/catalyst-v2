import type { StatusTone } from "#lib/components/shared/types.ts";

import { formatCount, matchCount } from "./format.ts";
import type {
  ArchiveConfirmation,
  BaseTableColumn,
} from "./presentation-types.ts";
import { sectionStatusBadge } from "./sections-presentation.ts";
import type { SectionStatusBadge } from "./sections-presentation.ts";

export interface SectionCourseListRow {
  adviserId: string;
  adviserName: string;
  archived: boolean;
  courseCode: string;
  courseName: string;
  id: string;
  programCode: string;
  sectionCode: string;
  sectionId: string;
  studentCount: number;
  termCode: string;
}

export interface SectionCourseStudentRow {
  name: string;
  studentId: string;
}

export interface SectionCourseDetailFact extends SectionCourseListRow {
  students: SectionCourseStudentRow[];
}

export type SectionCourseTableColumn<Row> = BaseTableColumn<Row>;

export const sectionCourseListColumns: readonly SectionCourseTableColumn<SectionCourseListRow>[] =
  [
    {
      id: "section",
      label: "Section",
      value: (course) => course.sectionCode,
    },
    {
      id: "course",
      label: "Course",
      value: (course) => `${course.courseName} (${course.courseCode})`,
    },
    {
      id: "program",
      label: "Program",
      value: (course) => course.programCode,
    },
    {
      id: "term",
      label: "Term",
      value: (course) => course.termCode,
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

export type SectionCourseCell =
  | { href: string; kind: "link"; text: string }
  | { kind: "badge"; label: string; tone: StatusTone }
  | { kind: "none" }
  | { kind: "numeric"; text: string }
  | { kind: "strong"; text: string }
  | { kind: "text"; text: string };

export const sectionCourseListCell = (
  course: SectionCourseListRow,
  columnId: string
) => {
  switch (columnId) {
    case "section": {
      return {
        href: `/admin/section-courses/${course.id}`,
        kind: "link",
        text:
          course.sectionId === ""
            ? `${course.programCode.toUpperCase()} · ${course.termCode}`
            : course.sectionCode,
      } satisfies SectionCourseCell;
    }

    case "course": {
      return {
        kind: "text",
        text: `${course.courseName} (${course.courseCode})`,
      } satisfies SectionCourseCell;
    }

    case "program": {
      return {
        kind: "text",
        text: course.programCode,
      } satisfies SectionCourseCell;
    }

    case "term": {
      return {
        kind: "text",
        text: course.termCode,
      } satisfies SectionCourseCell;
    }

    case "adviser": {
      return {
        kind: "text",
        text: course.adviserName,
      } satisfies SectionCourseCell;
    }

    case "status": {
      const badge = sectionStatusBadge(course.archived);

      return {
        kind: "badge",
        label: badge.label,
        tone: badge.tone,
      } satisfies SectionCourseCell;
    }

    case "students": {
      return {
        kind: "numeric",
        text: formatCount(course.studentCount, "student"),
      } satisfies SectionCourseCell;
    }

    default: {
      return { kind: "none" } satisfies SectionCourseCell;
    }
  }
};

export const sectionCourseListResultLabel = (total: number) =>
  matchCount(total, "section course");

export interface SectionCourseOption {
  label: string;
  value: string;
}

export const initialBulkReassignValues = (
  advisers: readonly SectionCourseOption[]
) => ({
  adviserId: advisers[0]?.value ?? "",
});

export interface SectionCourseFormFeedback {
  error?: string;
  fieldErrors?: Record<string, string>;
}

export interface SectionCourseBulkErrors {
  adviserId: string | undefined;
  ids: string | undefined;
  reason: string | undefined;
}

export const sectionCourseBulkErrors = (
  form: SectionCourseFormFeedback | null | undefined
) =>
  ({
    adviserId: form?.fieldErrors?.["adviserId"],
    ids: form?.fieldErrors?.["ids"],
    reason: form?.fieldErrors?.["reason"],
  }) satisfies SectionCourseBulkErrors;

export const sectionCourseBulkSubmitLabel = (busy: boolean) =>
  busy ? "Reassigning advisers…" : "Reassign selected advisers";

export const initialSectionCourseCreateValues = (input: {
  advisers: readonly SectionCourseOption[];
  courses: readonly SectionCourseOption[];
  sections: readonly SectionCourseOption[];
}) => ({
  adviserId: input.advisers[0]?.value ?? "",
  courseCode: input.courses[0]?.value ?? "",
  sectionId: input.sections[0]?.value ?? "",
});

export const initialProgramAdviserCreateValues = (input: {
  advisers: readonly SectionCourseOption[];
  programs: readonly SectionCourseOption[];
  terms: readonly SectionCourseOption[];
}) => ({
  adviserId: input.advisers[0]?.value ?? "",
  programCode: input.programs[0]?.value ?? "",
  termCode: input.terms[0]?.value ?? "",
});

export const sectionCourseCreateSubmitLabel = (busy: boolean) =>
  busy ? "Creating section course…" : "Create section course";

export interface SectionCourseDetailHeading {
  description: string;
  pageTitle: string;
  sectionHref: string | null;
  title: string;
}

export const sectionCourseDetailHeading = (
  course: SectionCourseDetailFact | null
) => {
  if (course === null) {
    return {
      description: "Section course details did not load.",
      pageTitle: "Section course · Catalyst",
      sectionHref: null,
      title: "Section course",
    } satisfies SectionCourseDetailHeading;
  }

  if (course.sectionId === "") {
    const label = course.programCode.toUpperCase();

    return {
      description: `${course.courseName} (${course.courseCode}) · ${label} · ${course.termCode}. All current and future sections inherit this adviser.`,
      pageTitle: `${label} · ${course.termCode} · Catalyst`,
      sectionHref: null,
      title: `${label} · ${course.termCode}`,
    } satisfies SectionCourseDetailHeading;
  }

  return {
    description: `${course.courseName} (${course.courseCode}) · ${course.programCode} · ${course.termCode}.`,
    pageTitle: `${course.sectionCode} · ${course.courseCode} · Catalyst`,
    sectionHref: `/admin/sections/${course.sectionId}`,
    title: course.sectionCode,
  } satisfies SectionCourseDetailHeading;
};

export const initialSectionCourseDetailValues = (
  course: SectionCourseDetailFact | null
) => ({
  adviserId: course?.adviserId ?? "",
});

export interface SectionCourseDetailSummary {
  adviserLabel: string;
  status: SectionStatusBadge;
  studentCountLabel: string;
}

export const sectionCourseDetailSummary = (course: SectionCourseDetailFact) =>
  ({
    adviserLabel: `Adviser ${course.adviserName}`,
    status: sectionStatusBadge(course.archived),
    studentCountLabel: formatCount(course.studentCount, "student"),
  }) satisfies SectionCourseDetailSummary;

export const sectionCourseDetailStudentColumns: readonly SectionCourseTableColumn<SectionCourseStudentRow>[] =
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

export const sectionCourseDetailStudentCell = (
  student: SectionCourseStudentRow,
  columnId: string
) => {
  switch (columnId) {
    case "name": {
      return { kind: "strong", text: student.name } satisfies SectionCourseCell;
    }

    case "studentId": {
      return {
        kind: "numeric",
        text: student.studentId || "Not set",
      } satisfies SectionCourseCell;
    }

    default: {
      return { kind: "none" } satisfies SectionCourseCell;
    }
  }
};

export type SectionCourseArchiveConfirmation = ArchiveConfirmation;

export const sectionCourseArchiveConfirmation = (archived: boolean) =>
  (archived
    ? {
        action: "?/restore",
        description: "The section course will return to active lists.",
        label: "Restore section course",
        reasonLabel: "Reason",
        reasonRequired: false,
        submitLabel: "Restore section course",
        title: "Restore this section course?",
        variant: "default",
      }
    : {
        action: "?/archive",
        description: "The section course will be hidden from active lists.",
        label: "Archive section course",
        reasonLabel: "Reason",
        reasonRequired: true,
        submitLabel: "Archive section course",
        title: "Archive this section course?",
        variant: "destructive",
      }) satisfies SectionCourseArchiveConfirmation;

export const sectionCourseReassignSubmitLabel = (busy: boolean) =>
  busy ? "Reassigning adviser…" : "Reassign adviser";
