export interface StudentFormValues {
  email: string;
  extensionName: string;
  firstName: string;
  middleName: string;
  programId: string;
  sectionCourseId: string;
  studentId: string;
  surname: string;
  yearLevel: string;
}

export interface StudentProgramOption {
  label: string;
  ojtStartYear: number;
  value: string;
}

export interface StudentSectionCourseOption {
  label: string;
  programId: string;
  value: string;
  yearLevel: number;
}

export interface StudentProgramSource {
  code: string;
  id: string;
  name: string;
  ojtStartYear: number;
}

export interface StudentSectionCourseSource {
  courseCode: string;
  id: string;
  programId: string;
  sectionCode: string;
  termId?: string;
  yearLevel: number;
}

export interface StudentOptionsSource {
  programs: readonly StudentProgramSource[];
  sectionCourses: readonly StudentSectionCourseSource[];
}

export type StudentOptionsRead =
  | { message?: string; ok: false }
  | { ok: true; value: StudentOptionsSource };

export interface StudentFormSource {
  email: string;
  extensionName: string;
  firstName: string;
  middleName: string;
  name: string;
  programId: string;
  sectionCourseId: string;
  studentId: string;
  surname: string;
  yearLevel: number;
}

export type StudentFormRead =
  | { message?: string; ok: false }
  | { ok: true; value: StudentFormSource };

export interface StudentFormModel {
  programs: StudentProgramOption[];
  sectionCourses: StudentSectionCourseOption[];
  values: StudentFormValues;
}

export interface StudentNewView {
  errorMessage: string;
  form: StudentFormModel | null;
}

export interface StudentDetailView {
  description: string;
  error: { description: string; title: string } | null;
  form: StudentFormModel | null;
}

export const emptyStudentFormValues: StudentFormValues = {
  email: "",
  extensionName: "",
  firstName: "",
  middleName: "",
  programId: "",
  sectionCourseId: "",
  studentId: "",
  surname: "",
  yearLevel: "",
};

export const studentFormOptions = (read: StudentOptionsRead) => {
  const programs = read.ok
    ? read.value.programs.map((program) => ({
        label: `${program.code} — ${program.name}`,
        ojtStartYear: program.ojtStartYear,
        value: program.id,
      }))
    : [];

  const sectionCourses = read.ok
    ? read.value.sectionCourses.map((section) => ({
        label: [
          section.sectionCode,
          section.courseCode,
          `Year ${section.yearLevel}`,
          section.termId,
        ]
          .filter((part) => part !== undefined && part !== "")
          .join(" · "),
        programId: section.programId,
        value: section.id,
        yearLevel: section.yearLevel,
      }))
    : [];

  return { programs, sectionCourses };
};

export const studentFormValues = (read: StudentFormRead) => {
  const values: StudentFormValues = read.ok
    ? {
        email: read.value.email,
        extensionName: read.value.extensionName,
        firstName: read.value.firstName,
        middleName: read.value.middleName,
        programId: read.value.programId,
        sectionCourseId: read.value.sectionCourseId,
        studentId: read.value.studentId,
        surname: read.value.surname,
        yearLevel: String(read.value.yearLevel),
      }
    : { ...emptyStudentFormValues };

  return values;
};

export const studentNewView = (input: { options: StudentOptionsRead }) => {
  if (!input.options.ok) {
    const view: StudentNewView = {
      errorMessage: input.options.message ?? "",
      form: null,
    };

    return view;
  }

  const options = studentFormOptions(input.options);

  const view: StudentNewView = {
    errorMessage: "",
    form: {
      programs: options.programs,
      sectionCourses: options.sectionCourses,
      values: { ...emptyStudentFormValues },
    },
  };

  return view;
};

export const studentDetailView = (input: {
  options: StudentOptionsRead;
  student: StudentFormRead;
}) => {
  const description = input.student.ok
    ? `${input.student.value.name} · ${input.student.value.studentId}`
    : "Student record.";

  if (input.student.ok && input.options.ok) {
    const options = studentFormOptions(input.options);

    const view: StudentDetailView = {
      description,
      error: null,
      form: {
        programs: options.programs,
        sectionCourses: options.sectionCourses,
        values: studentFormValues(input.student),
      },
    };

    return view;
  }

  if (!input.student.ok) {
    const view: StudentDetailView = {
      description,
      error: {
        description: input.student.message ?? "",
        title: "The student did not load",
      },
      form: null,
    };

    return view;
  }

  const view: StudentDetailView = {
    description,
    error: {
      description: input.options.ok ? "" : (input.options.message ?? ""),
      title: "The form options did not load",
    },
    form: null,
  };

  return view;
};
