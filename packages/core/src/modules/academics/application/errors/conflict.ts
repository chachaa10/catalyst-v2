import { Data } from "effect";

export type AcademicsConflictReason =
  | "active_placement_exists"
  | "active_term_exists"
  | "active_term_exists_close"
  | "adviser_inactive"
  | "adviser_role"
  | "adviser_scope_mismatch"
  | "duplicate_record"
  | "enrollment_program_mismatch"
  | "enrollment_year_mismatch"
  | "program_adviser_exists"
  | "section_already_archived"
  | "section_archived"
  | "section_archived_plain"
  | "section_code_exists"
  | "section_course_already_archived"
  | "section_course_archived"
  | "section_course_archived_plain"
  | "section_course_in_use"
  | "section_course_inactive_term"
  | "section_course_not_archived"
  | "section_has_courses"
  | "section_not_archived"
  | "section_restore_first"
  | "term_active_archive"
  | "term_already_archived"
  | "term_archived"
  | "term_archived_plain"
  | "term_code_exists"
  | "term_has_sections"
  | "term_not_archived"
  | "term_overlap"
  | "term_restore_first"
  | "term_transition_invalid";

export class AcademicsConflictError extends Data.TaggedError(
  "AcademicsConflictError"
)<{
  readonly from?: string | undefined;
  readonly reason: AcademicsConflictReason;
  readonly to?: string | undefined;
  readonly transient: false;
}> {}

export const academicsConflictError = (
  reason: AcademicsConflictReason,
  options?: {
    readonly from?: string | undefined;
    readonly to?: string | undefined;
  }
) =>
  new AcademicsConflictError({
    from: options?.from,
    reason,
    to: options?.to,
    transient: false,
  });
