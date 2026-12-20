import { Data } from "effect";

export type StudentDatabaseReason =
  | "authorize"
  | "record_sensitive_read"
  | "could_not_create_the_accounts"
  | "could_not_load_your_profile"
  | "could_not_read_the_form_options"
  | "could_not_read_the_image_limit"
  | "could_not_read_the_placements"
  | "could_not_read_the_profile_photo"
  | "could_not_read_the_program"
  | "could_not_read_the_requests"
  | "could_not_read_the_section_course"
  | "could_not_read_the_student"
  | "could_not_read_the_students"
  | "could_not_remove_the_profile_photo"
  | "could_not_save_the_correction_request"
  | "could_not_save_the_import_rows"
  | "could_not_save_the_profile_photo"
  | "could_not_save_the_request"
  | "could_not_save_the_student"
  | "could_not_save_your_personal_information"
  | "could_not_save_your_skills";

export class StudentDatabaseError extends Data.TaggedError(
  "StudentDatabaseError"
)<{
  readonly cause?: unknown;
  readonly reason: StudentDatabaseReason;
  readonly transient: true;
}> {}

export const studentDatabaseError = (
  reason: StudentDatabaseReason,
  cause?: unknown
) => new StudentDatabaseError({ cause, reason, transient: true });
