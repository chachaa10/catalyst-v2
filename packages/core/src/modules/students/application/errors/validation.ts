import { Data } from "effect";

export type StudentValidationReason =
  | "choose_a_section_course"
  | "choose_skills_from_the_catalog"
  | "choose_the_program_the_student_studies"
  | "choose_the_request_type"
  | "enter_8_digits_for_the_student_id"
  | "enter_a_valid_email"
  | "enter_the_details_use_10_characters_or_more"
  | "enter_the_first_name"
  | "enter_the_surname"
  | "keep_the_details_to_2000_characters"
  | "select_at_least_one_student"
  | "select_the_year_level"
  | "the_file_holds_no_row"
  | "the_header_does_not_match_the_template"
  | "the_section_course_must_belong_to_the_program"
  | "the_section_year_must_match_the_student_year"
  | "the_year_level_must_match_the_program_ojt_year";

export class StudentValidationError extends Data.TaggedError(
  "StudentValidationError"
)<{
  readonly reason: StudentValidationReason;
  readonly transient: false;
}> {}

export const studentValidationError = (reason: StudentValidationReason) =>
  new StudentValidationError({ reason, transient: false });
