import { formatStatus, matchCount } from "./format.ts";

export interface StudentRow {
  accountState: string;
  email: string;
  id: string;
  name: string;
  placementState: string;
  programCode: string;
  sectionCode: string;
  sectionCourse: string;
  sectionCourseId: string;
  studentId: string;
  userId: string | null;
  yearLevel: number;
}

export interface RosterTableColumn<Row> {
  align?: "right";
  fixed?: boolean;
  id: string;
  label: string;
  sortable?: boolean;
  value: (row: Row) => string | number;
}

export interface RosterStudentsPage {
  page: number;
  pageCount: number;
  rows: readonly StudentRow[];
  search: string;
  size: number;
  total: number;
}

export type RosterStudentsRead =
  | { message?: string; ok: false }
  | { ok: true; value: RosterStudentsPage };

export interface RosterListInput {
  search: string;
  students: RosterStudentsRead;
}

export type StudentRosterCell =
  | { ariaLabel: string; href: string; kind: "action"; label: string }
  | {
      emailLabel: string;
      href: string;
      initials: string;
      kind: "student";
      name: string;
    }
  | { kind: "numeric"; text: string }
  | { kind: "program"; label: string; style: string }
  | { kind: "status"; label: string }
  | { kind: "studentId"; text: string }
  | { kind: "text"; text: string };

export interface RosterListView {
  cell: (student: StudentRow, columnId: string) => StudentRosterCell;
  columns: readonly RosterTableColumn<StudentRow>[];
  emptyDescription: string;
  errorMessage: string;
  ok: boolean;
  page: number;
  pageCount: number;
  resultLabel: string;
  rows: readonly StudentRow[];
  search: string;
  selectable: (student: StudentRow) => boolean;
  size: number;
  total: number;
}

export const studentDetailHref = (id: string) => `/admin/students/${id}`;

export const studentInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/u)
    .filter((part) => part !== "")
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "?";

export const studentProgramStyle = (code: string) => {
  const key = code.toLowerCase();

  return `background-color: var(--program-${key}-soft, var(--muted)); color: var(--program-${key}-ink, var(--muted-foreground))`;
};

export const studentRowKey = (student: StudentRow) => student.id;

export const studentSelectable = (student: StudentRow) =>
  student.accountState === "none";

export const rosterColumns: readonly RosterTableColumn<StudentRow>[] = [
  {
    id: "studentId",
    label: "Student ID",
    value: (student) => student.studentId,
  },
  { id: "student", label: "Student", value: (student) => student.name },
  { id: "program", label: "Program", value: (student) => student.programCode },
  { id: "section", label: "Section", value: (student) => student.sectionCode },
  {
    align: "right",
    id: "year",
    label: "Year",
    value: (student) => student.yearLevel,
  },
  {
    id: "account",
    label: "Account",
    value: (student) => formatStatus(student.accountState),
  },
  {
    id: "placement",
    label: "Placement",
    value: (student) => formatStatus(student.placementState),
  },
  {
    fixed: true,
    id: "action",
    label: "Action",
    sortable: false,
    value: (student) => student.name,
  },
];

export const studentRosterCell = (student: StudentRow, columnId: string) => {
  switch (columnId) {
    case "studentId": {
      return {
        kind: "studentId",
        text: student.studentId,
      } satisfies StudentRosterCell;
    }

    case "student": {
      return {
        emailLabel: student.email || "Not set",
        href: studentDetailHref(student.id),
        initials: studentInitials(student.name),
        kind: "student",
        name: student.name,
      } satisfies StudentRosterCell;
    }

    case "program": {
      return {
        kind: "program",
        label: student.programCode,
        style: studentProgramStyle(student.programCode),
      } satisfies StudentRosterCell;
    }

    case "section": {
      return {
        kind: "text",
        text: student.sectionCode,
      } satisfies StudentRosterCell;
    }

    case "year": {
      return {
        kind: "numeric",
        text: String(student.yearLevel),
      } satisfies StudentRosterCell;
    }

    case "account": {
      return {
        kind: "status",
        label: formatStatus(student.accountState),
      } satisfies StudentRosterCell;
    }

    case "placement": {
      return {
        kind: "status",
        label: formatStatus(student.placementState),
      } satisfies StudentRosterCell;
    }

    case "action": {
      return {
        ariaLabel: `Edit ${student.name}`,
        href: studentDetailHref(student.id),
        kind: "action",
        label: "Edit",
      } satisfies StudentRosterCell;
    }

    default: {
      return { kind: "text", text: "" } satisfies StudentRosterCell;
    }
  }
};

export const rosterListView = (input: RosterListInput) => {
  const { ok } = input.students;
  const page = ok ? input.students.value : null;
  const total = page?.total ?? 0;
  const { search } = input;

  const view: RosterListView = {
    cell: studentRosterCell,
    columns: rosterColumns,
    emptyDescription: search
      ? "No student matches the search."
      : "Students will appear here after you add or import them.",
    errorMessage: ok ? "" : (input.students.message ?? ""),
    ok,
    page: page?.page ?? 1,
    pageCount: page?.pageCount ?? 1,
    resultLabel: matchCount(total, "student"),
    rows: page?.rows ?? [],
    search,
    selectable: studentSelectable,
    size: page?.size ?? 20,
    total,
  };

  return view;
};
