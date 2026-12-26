import { Data } from "effect";

export type AcademicsValidationReason =
  | "actor_invalid"
  | "course_hours_invalid"
  | "handoff_reason_required"
  | "hours_out_of_range"
  | "minutes_invalid"
  | "ojt_start_year_invalid"
  | "section_code_no_year"
  | "section_duplicate"
  | "section_letter_invalid"
  | "section_year_mismatch"
  | "term_create_planned"
  | "term_date_order"
  | "term_dates_invalid"
  | "term_range_too_short";

export class AcademicsValidationError extends Data.TaggedError(
  "AcademicsValidationError"
)<{
  readonly code?: string | undefined;
  readonly reason: AcademicsValidationReason;
  readonly transient: false;
}> {}

export const academicsValidationError = (
  reason: AcademicsValidationReason,
  options?: { readonly code?: string | undefined }
) =>
  new AcademicsValidationError({
    code: options?.code,
    reason,
    transient: false,
  });
