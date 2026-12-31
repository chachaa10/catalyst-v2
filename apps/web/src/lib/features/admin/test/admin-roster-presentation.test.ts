import { describe, expect, it } from "vite-plus/test";

import { formatStatus } from "@/lib/features/admin/format";
import {
  rosterColumns,
  rosterListView,
  studentDetailHref,
  studentInitials,
  studentProgramStyle,
  studentRosterCell,
  studentRowKey,
  studentSelectable,
} from "@/lib/features/admin/roster-presentation";
import type {
  RosterListInput,
  StudentRow,
} from "@/lib/features/admin/roster-presentation";

const studentOf: (overrides?: Partial<StudentRow>) => StudentRow = (
  overrides = {}
) => ({
  accountState: "none",
  email: "mika@example.com",
  id: "student-1",
  name: "Mika Reyes",
  placementState: "active",
  programCode: "BSCE",
  sectionCode: "BSIS3A",
  sectionCourse: "BSIS3A ETHICS",
  sectionCourseId: "section-1",
  studentId: "2026-0001",
  userId: null,
  yearLevel: 3,
  ...overrides,
});

const listInputOf: (overrides?: Partial<RosterListInput>) => RosterListInput = (
  overrides = {}
) => ({
  search: "",
  students: {
    ok: true,
    value: {
      page: 1,
      pageCount: 1,
      rows: [studentOf()],
      search: "",
      size: 20,
      total: 1,
    },
  },
  ...overrides,
});

describe("the student roster helpers", () => {
  it("builds the initials from the first two names", () => {
    expect(studentInitials("Mika Reyes")).toBe("MR");
    expect(studentInitials("  mika   reyes  ")).toBe("MR");
    expect(studentInitials("Mika")).toBe("M");
    expect(studentInitials("Mika Reyes Santos")).toBe("MR");
    expect(studentInitials("   ")).toBe("?");
  });

  it("builds the detail links and program styles", () => {
    expect(studentDetailHref("student-1")).toBe("/admin/students/student-1");
    expect(studentProgramStyle("BSCE")).toBe(
      "background-color: var(--program-bsce-soft, var(--muted)); color: var(--program-bsce-ink, var(--muted-foreground))"
    );
  });

  it("builds the row key and the selectable flag", () => {
    expect(studentRowKey(studentOf())).toBe("student-1");
    expect(studentSelectable(studentOf({ accountState: "none" }))).toBeTruthy();
    expect(
      studentSelectable(studentOf({ accountState: "active" }))
    ).toBeFalsy();
    expect(
      studentSelectable(studentOf({ accountState: "deactivated" }))
    ).toBeFalsy();
  });
});

describe("the student roster table", () => {
  it("defines the roster columns in order with formatted values", () => {
    const student = studentOf();

    expect(
      rosterColumns.map((column) => ({
        align: column.align,
        fixed: column.fixed,
        id: column.id,
        label: column.label,
        sortable: column.sortable,
        value: column.value(student),
      }))
    ).toStrictEqual([
      {
        align: undefined,
        fixed: undefined,
        id: "studentId",
        label: "Student ID",
        sortable: undefined,
        value: "2026-0001",
      },
      {
        align: undefined,
        fixed: undefined,
        id: "student",
        label: "Student",
        sortable: undefined,
        value: "Mika Reyes",
      },
      {
        align: undefined,
        fixed: undefined,
        id: "program",
        label: "Program",
        sortable: undefined,
        value: "BSCE",
      },
      {
        align: undefined,
        fixed: undefined,
        id: "section",
        label: "Section",
        sortable: undefined,
        value: "BSIS3A",
      },
      {
        align: "right",
        fixed: undefined,
        id: "year",
        label: "Year",
        sortable: undefined,
        value: 3,
      },
      {
        align: undefined,
        fixed: undefined,
        id: "account",
        label: "Account",
        sortable: undefined,
        value: formatStatus("none"),
      },
      {
        align: undefined,
        fixed: undefined,
        id: "placement",
        label: "Placement",
        sortable: undefined,
        value: formatStatus("active"),
      },
      {
        align: undefined,
        fixed: true,
        id: "action",
        label: "Action",
        sortable: false,
        value: "Mika Reyes",
      },
    ]);
  });

  it("maps each roster cell to its display model", () => {
    const student = studentOf({ email: "" });

    expect([
      studentRosterCell(student, "studentId"),
      studentRosterCell(student, "student"),
      studentRosterCell(student, "program"),
      studentRosterCell(student, "section"),
      studentRosterCell(student, "year"),
      studentRosterCell(student, "account"),
      studentRosterCell(student, "placement"),
      studentRosterCell(student, "action"),
    ]).toStrictEqual([
      { kind: "studentId", text: "2026-0001" },
      {
        emailLabel: "Not set",
        href: "/admin/students/student-1",
        initials: "MR",
        kind: "student",
        name: "Mika Reyes",
      },
      {
        kind: "program",
        label: "BSCE",
        style:
          "background-color: var(--program-bsce-soft, var(--muted)); color: var(--program-bsce-ink, var(--muted-foreground))",
      },
      { kind: "text", text: "BSIS3A" },
      { kind: "numeric", text: "3" },
      { kind: "status", label: formatStatus("none") },
      { kind: "status", label: formatStatus("active") },
      {
        ariaLabel: "Edit Mika Reyes",
        href: "/admin/students/student-1",
        kind: "action",
        label: "Edit",
      },
    ]);
  });
});

describe("the student roster list view", () => {
  it("derives the rows, columns, labels, and pager state", () => {
    const view = rosterListView(
      listInputOf({
        search: "mika",
        students: {
          ok: true,
          value: {
            page: 2,
            pageCount: 3,
            rows: [studentOf()],
            search: "mika",
            size: 10,
            total: 21,
          },
        },
      })
    );

    expect({
      columns: view.columns.map((column) => column.id),
      emptyDescription: view.emptyDescription,
      errorMessage: view.errorMessage,
      ok: view.ok,
      page: view.page,
      pageCount: view.pageCount,
      resultLabel: view.resultLabel,
      rows: view.rows.map((row) => row.id),
      search: view.search,
      size: view.size,
      total: view.total,
    }).toStrictEqual({
      columns: [
        "studentId",
        "student",
        "program",
        "section",
        "year",
        "account",
        "placement",
        "action",
      ],
      emptyDescription: "No student matches the search.",
      errorMessage: "",
      ok: true,
      page: 2,
      pageCount: 3,
      resultLabel: "21 students match.",
      rows: ["student-1"],
      search: "mika",
      size: 10,
      total: 21,
    });
  });

  it("names the empty roster when there is no search", () => {
    const view = rosterListView(
      listInputOf({
        students: {
          ok: true,
          value: {
            page: 1,
            pageCount: 1,
            rows: [],
            search: "",
            size: 20,
            total: 0,
          },
        },
      })
    );

    expect(view.emptyDescription).toBe(
      "Students will appear here after you add or import them."
    );
    expect(view.resultLabel).toBe("0 students match.");
  });

  it("keeps the read error and hides rows when the list fails", () => {
    const view = rosterListView(
      listInputOf({
        students: { message: "Students did not load", ok: false },
      })
    );

    expect(view.ok).toBeFalsy();
    expect(view.errorMessage).toBe("Students did not load");
    expect(view.rows).toStrictEqual([]);
    expect(view.total).toBe(0);
  });
});
