import { Data } from "effect";

export type InternshipValidationReason =
  | "choose_distinct_registered_locations"
  | "choose_an_allowance_category"
  | "choose_approved_application_requirements"
  | "choose_company_programs"
  | "choose_distinct_posting_skills"
  | "enter_a_future_publication_time"
  | "enter_posting_responsibilities"
  | "choose_a_review_decision"
  | "choose_a_valid_takedown_category"
  | "choose_the_company_for_the_posting"
  | "choose_the_program_for_the_posting"
  | "enter_500_slots_or_fewer"
  | "enter_a_search_name_with_100_characters_or_fewer"
  | "enter_a_valid_date"
  | "enter_one_slot_or_more"
  | "enter_the_work_location"
  | "keep_the_archive_reason_to_500_characters_or_fewer"
  | "keep_the_review_note_to_2000_characters_or_fewer"
  | "keep_the_takedown_explanation_to_2000_characters_or_fewer"
  | "sign_in_to_save_bookmarks"
  | "sign_in_to_save_searches"
  | "sign_in_to_update_searches"
  | "the_account_holds_no_company_scope"
  | "the_account_is_invalid"
  | "the_deadline_must_fall_before_the_start_date"
  | "the_description_needs_20_characters_or_more"
  | "the_end_date_must_follow_the_start_date"
  | "the_title_needs_3_characters_or_more"
  | "write_a_reason_with_5_characters_or_more"
  | "write_a_takedown_explanation_with_5_characters_or_more";

export class InternshipValidationError extends Data.TaggedError(
  "InternshipValidationError"
)<{
  readonly reason: InternshipValidationReason;
  readonly transient: false;
}> {}

export const internshipValidationError = (reason: InternshipValidationReason) =>
  new InternshipValidationError({ reason, transient: false });
