import { describe, expect, it } from "vite-plus/test";

import {
  emptyStudentFormValues,
  studentDetailView,
  studentFormOptions,
  studentFormValues,
  studentNewView,
} from "@/lib/features/users/student-form-presentation";
import type {
  StudentFormRead,
  StudentOptionsRead,
} from "@/lib/features/users/student-form-presentation";

const optionsReadOf: (
  overrides?: Partial<StudentOptionsRead>
) => StudentOptionsRead = (overrides = {}) => ({
  ok: true,
  value: {
    programs: [
      {
        code: "BSCE",
        id: "program-1",
        name: "Civil Engineering",
        ojtStartYear: 3,
      },
    ],
    sectionCourses: [
      {
        courseCode: "CE301",
        id: "section-1",
        programId: "program-1",
        sectionCode: "BSCE3A",
        termId: "term-1",
        yearLevel: 3,
      },
    ],
  },
  ...overrides,
});

const studentReadOf: (
  overrides?: Partial<StudentFormRead>
) => StudentFormRead = (overrides = {}) => ({
  ok: true,
  value: {
    email: "mika@example.com",
    extensionName: "Jr.",
    firstName: "Mika",
    middleName: "Santos",
    name: "Mika Reyes Santos",
    programId: "program-1",
    sectionCourseId: "section-1",
    studentId: "2026-0001",
    surname: "Reyes",
    yearLevel: 3,
  },
  ...overrides,
});

describe("the student form presentation", () => {
  it("keeps the empty form values", () => {
    expect(emptyStudentFormValues).toStrictEqual({
      email: "",
      extensionName: "",
      firstName: "",
      middleName: "",
      programId: "",
      sectionCourseId: "",
      studentId: "",
      surname: "",
      yearLevel: "",
    });
  });

  it("maps the options into labelled program and section course choices", () => {
    expect(studentFormOptions(optionsReadOf())).toStrictEqual({
      programs: [
        {
          label: "BSCE — Civil Engineering",
          ojtStartYear: 3,
          value: "program-1",
        },
      ],
      sectionCourses: [
        {
          label: "BSCE3A · CE301 · Year 3 · term-1",
          programId: "program-1",
          value: "section-1",
          yearLevel: 3,
        },
      ],
    });
  });

  it("returns empty options when the options read fails", () => {
    expect(
      studentFormOptions({ message: "Options did not load", ok: false })
    ).toStrictEqual({ programs: [], sectionCourses: [] });
  });

  it("maps the student record into form values", () => {
    expect(studentFormValues(studentReadOf())).toStrictEqual({
      email: "mika@example.com",
      extensionName: "Jr.",
      firstName: "Mika",
      middleName: "Santos",
      programId: "program-1",
      sectionCourseId: "section-1",
      studentId: "2026-0001",
      surname: "Reyes",
      yearLevel: "3",
    });
  });

  it("returns the empty form values when the student read fails", () => {
    expect(
      studentFormValues({ message: "Student did not load", ok: false })
    ).toStrictEqual(emptyStudentFormValues);
  });
});

describe("the new student view", () => {
  it("builds the empty form with the mapped options", () => {
    expect(studentNewView({ options: optionsReadOf() })).toStrictEqual({
      errorMessage: "",
      form: {
        programs: [
          {
            label: "BSCE — Civil Engineering",
            ojtStartYear: 3,
            value: "program-1",
          },
        ],
        sectionCourses: [
          {
            label: "BSCE3A · CE301 · Year 3 · term-1",
            programId: "program-1",
            value: "section-1",
            yearLevel: 3,
          },
        ],
        values: emptyStudentFormValues,
      },
    });
  });

  it("keeps the options error when the options read fails", () => {
    expect(
      studentNewView({
        options: { message: "The form options did not load", ok: false },
      })
    ).toStrictEqual({
      errorMessage: "The form options did not load",
      form: null,
    });
  });
});

describe("the student detail view", () => {
  it("builds the description and the prefilled form", () => {
    const view = studentDetailView({
      options: optionsReadOf(),
      student: studentReadOf(),
    });

    expect(view.description).toBe("Mika Reyes Santos · 2026-0001");
    expect(view.error).toBeNull();
    expect(view.form?.values.studentId).toBe("2026-0001");
    expect(view.form?.programs).toStrictEqual([
      {
        label: "BSCE — Civil Engineering",
        ojtStartYear: 3,
        value: "program-1",
      },
    ]);
  });

  it("shows the record description when the student read fails", () => {
    const view = studentDetailView({
      options: optionsReadOf(),
      student: { message: "The student did not load", ok: false },
    });

    expect(view).toStrictEqual({
      description: "Student record.",
      error: {
        description: "The student did not load",
        title: "The student did not load",
      },
      form: null,
    });
  });

  it("shows the options error when only the options read fails", () => {
    const view = studentDetailView({
      options: { message: "The form options did not load", ok: false },
      student: studentReadOf(),
    });

    expect(view.description).toBe("Mika Reyes Santos · 2026-0001");
    expect(view.error).toStrictEqual({
      description: "The form options did not load",
      title: "The form options did not load",
    });
    expect(view.form).toBeNull();
  });
});
