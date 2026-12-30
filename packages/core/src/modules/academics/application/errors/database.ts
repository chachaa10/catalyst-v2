import { Data } from "effect";

export type AcademicsDatabaseReason =
  | "archive_section"
  | "authorize"
  | "archive_section_course"
  | "archive_term"
  | "assign_program_adviser"
  | "assign_section_course"
  | "create_section"
  | "create_section_course"
  | "create_term"
  | "get_active_term"
  | "list_advisers"
  | "list_program_advisers"
  | "list_courses"
  | "list_programs"
  | "list_section_courses"
  | "list_sections"
  | "list_term_ranges"
  | "list_enrollments"
  | "list_terms"
  | "read_adviser_scope"
  | "read_audit"
  | "read_school_calendar"
  | "read_section"
  | "read_section_course"
  | "read_term"
  | "reassign_adviser"
  | "restore_section"
  | "restore_section_course"
  | "restore_term"
  | "set_program_hours_target"
  | "set_program_ojt_start"
  | "set_term_state"
  | "update_course_hours"
  | "update_section"
  | "update_term";

export class AcademicsDatabaseError extends Data.TaggedError(
  "AcademicsDatabaseError"
)<{
  readonly cause?: unknown;
  readonly reason: AcademicsDatabaseReason;
  readonly transient: true;
}> {}

export const academicsDatabaseError = (
  reason: AcademicsDatabaseReason,
  cause?: unknown
) => new AcademicsDatabaseError({ cause, reason, transient: true });
