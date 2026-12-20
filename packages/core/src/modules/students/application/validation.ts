import type { ProgramOption } from "@core/modules/students/domain/students";
import {
  emailPattern,
  studentIdPattern,
  studentYearLevels,
} from "@core/modules/students/domain/students";

export interface StudentFields {
  email: string;
  firstName: string;
  studentId: string;
  surname: string;
  yearLevel: number;
}

export type StudentValidationReason =
  | "enter_8_digits_for_the_student_id"
  | "enter_the_first_name"
  | "enter_the_surname"
  | "enter_a_valid_email"
  | "select_the_year_level";

export const validateStudentFieldReasons = (
  fields: StudentFields
): StudentValidationReason[] => {
  const reasons: StudentValidationReason[] = [];

  if (!studentIdPattern.test(fields.studentId.trim())) {
    reasons.push("enter_8_digits_for_the_student_id");
  }

  if (fields.firstName.trim() === "") {
    reasons.push("enter_the_first_name");
  }

  if (fields.surname.trim() === "") {
    reasons.push("enter_the_surname");
  }

  const email = fields.email.trim();

  if (email.length > 0 && !emailPattern.test(email)) {
    reasons.push("enter_a_valid_email");
  }

  if (!studentYearLevels.some((level) => level === fields.yearLevel)) {
    reasons.push("select_the_year_level");
  }

  return reasons;
};

export const validateStudentFields = (fields: StudentFields) => {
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

  if (!studentYearLevels.some((level) => level === fields.yearLevel)) {
    errors.push("Select the year level.");
  }

  return errors;
};

export const validateProgramYearReasons = (
  yearLevel: number,
  program: ProgramOption
) =>
  yearLevel === program.ojtStartYear
    ? []
    : (["the_year_level_must_match_the_program_ojt_year"] as const);

export const validateProgramYear = (
  yearLevel: number,
  program: ProgramOption
) =>
  yearLevel === program.ojtStartYear
    ? []
    : ["The year level must match the program OJT year."];
