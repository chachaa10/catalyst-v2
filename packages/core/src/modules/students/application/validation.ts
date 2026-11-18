import type { ProgramOption } from "../domain/students";
import {
  emailPattern,
  studentIdPattern,
  studentYearLevels,
} from "../domain/students";

export interface StudentFields {
  email: string;
  firstName: string;
  studentId: string;
  surname: string;
  yearLevel: number;
}

/** The form and the import share these field rules. */
export const validateStudentFields = (fields: StudentFields): string[] => {
  const errors: string[] = [];
  if (!studentIdPattern.test(fields.studentId.trim())) {
    errors.push("Enter 8 digits for the student ID.");
  }
  if (fields.firstName.trim() === "") {
    errors.push("Enter the first name.");
  }
  if (fields.surname.trim() === "") {
    errors.push("Enter the surname.");
  }
  const email = fields.email.trim();
  if (email.length > 0 && !emailPattern.test(email)) {
    errors.push("Enter a valid email.");
  }
  if (!(studentYearLevels as readonly number[]).includes(fields.yearLevel)) {
    errors.push("Select the year level.");
  }
  return errors;
};

/** The year level must match the program OJT year. */
export const validateProgramYear = (
  yearLevel: number,
  program: ProgramOption
): string[] =>
  yearLevel === program.ojtStartYear
    ? []
    : ["The year level must match the program OJT year."];
