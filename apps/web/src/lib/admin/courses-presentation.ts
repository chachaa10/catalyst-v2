export interface CourseListRow {
  id: string;
  livePlacementCount: number | null;
  name: string;
  ojtStartYear: number | null;
  requiredHours: number | null;
  sectionCount: number | null;
  studentCount: number | null;
}

export interface CourseTableColumn<Row> {
  align?: "right";
  description?: string;
  fixed?: boolean;
  id: string;
  label: string;
  sortable?: boolean;
  value: (row: Row) => string | number;
}

export type CourseCell =
  | { id: string; kind: "course"; name: string }
  | {
      ariaLabel: string;
      buttonId: string;
      kind: "edit";
      label: string;
    }
  | { kind: "muted"; text: string }
  | { kind: "none" }
  | { kind: "numeric"; text: string };

export const courseEditButtonId = (courseId: string) => `edit-${courseId}`;

const countColumn = (
  id: string,
  label: string,
  pick: (course: CourseListRow) => number | null,
  description?: string
) => {
  const column: CourseTableColumn<CourseListRow> = {
    align: "right",
    id,
    label,
    value: (course) => pick(course) ?? "",
  };

  return description === undefined ? column : { ...column, description };
};

export const courseColumns: readonly CourseTableColumn<CourseListRow>[] = [
  {
    fixed: true,
    id: "course",
    label: "Course",
    value: (course) => `${course.name} ${course.id}`,
  },
  countColumn("sections", "Sections", (course) => course.sectionCount),
  countColumn("students", "Students", (course) => course.studentCount),
  countColumn(
    "livePlacements",
    "Placements",
    (course) => course.livePlacementCount,
    "Live placements"
  ),
  countColumn(
    "requiredHours",
    "Hours",
    (course) => course.requiredHours,
    "Required OJT hours"
  ),
  {
    align: "right",
    id: "ojtStart",
    label: "OJT start",
    value: (course) =>
      course.ojtStartYear === null ? "" : `Year ${course.ojtStartYear}`,
  },
  {
    align: "right",
    fixed: true,
    id: "edit",
    label: "Edit",
    sortable: false,
    value: () => "",
  },
];

const countCell = (value: number | null) => {
  if (value === null) {
    return { kind: "muted", text: "—" } satisfies CourseCell;
  }

  return { kind: "numeric", text: String(value) } satisfies CourseCell;
};

export const courseCell = (course: CourseListRow, columnId: string) => {
  switch (columnId) {
    case "course": {
      return {
        id: course.id,
        kind: "course",
        name: course.name,
      } satisfies CourseCell;
    }

    case "sections": {
      return countCell(course.sectionCount);
    }

    case "students": {
      return countCell(course.studentCount);
    }

    case "livePlacements": {
      return countCell(course.livePlacementCount);
    }

    case "requiredHours": {
      return countCell(course.requiredHours);
    }

    case "ojtStart": {
      if (course.ojtStartYear === null) {
        return { kind: "muted", text: "—" } satisfies CourseCell;
      }

      return {
        kind: "numeric",
        text: `Year ${course.ojtStartYear}`,
      } satisfies CourseCell;
    }

    case "edit": {
      return {
        ariaLabel: `Edit ${course.name}`,
        buttonId: courseEditButtonId(course.id),
        kind: "edit",
        label: "Edit",
      } satisfies CourseCell;
    }

    default: {
      return { kind: "none" } satisfies CourseCell;
    }
  }
};

export interface CourseEditorInput {
  course: CourseListRow;
  errorCourseId: string | null;
  formError: string | undefined;
}

export interface CourseEditorView {
  description: string;
  error: string | undefined;
  focusTargetId: string;
  id: string;
  ojtStartYearId: string;
  ojtStartYearValue: string;
  requiredHoursId: string;
  requiredHoursValue: string;
  title: string;
}

export const courseEditorView = (input: CourseEditorInput) => {
  const { course } = input;

  const view: CourseEditorView = {
    description: `Required OJT hours and start year for ${course.id.toUpperCase()}`,
    error: input.errorCourseId === course.id ? input.formError : undefined,
    focusTargetId: courseEditButtonId(course.id),
    id: course.id,
    ojtStartYearId: `ojt-start-year-${course.id}`,
    ojtStartYearValue:
      course.ojtStartYear === null ? "" : String(course.ojtStartYear),
    requiredHoursId: `required-hours-${course.id}`,
    requiredHoursValue:
      course.requiredHours === null ? "" : String(course.requiredHours),
    title: `Edit ${course.name}`,
  };

  return view;
};

export type CourseSettingsOutcome = "failure" | "other" | "saved";

export const courseSettingsOutcome = (resultType: string) => {
  if (resultType === "failure") {
    return "failure";
  }

  if (resultType === "redirect" || resultType === "success") {
    return "saved";
  }

  return "other";
};

export const courseSettingsSubmitLabel = (busy: boolean) =>
  busy ? "Saving…" : "Save changes";
