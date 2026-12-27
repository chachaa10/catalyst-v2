import { Data } from "effect";

export type InternshipConflictReason =
  | "published_posting_terms_are_locked"
  | "cancel_scheduled_publication_first"
  | "only_independent_drafts_can_be_deleted"
  | "a_closed_posting_does_not_change"
  | "reached_target_requires_override"
  | "a_posting_reopens_before_its_deadline_while_the_term_is_active"
  | "close_the_posting_and_open_a_new_one_after_the_first_application"
  | "deadline_passed"
  | "free_slot_missing"
  | "not_a_draft"
  | "only_a_published_posting_can_be_taken_down"
  | "only_a_published_posting_closes"
  | "posting_already_taken_down"
  | "posting_correction_approved"
  | "posting_correction_under_review"
  | "posting_has_unresolved_applications"
  | "posting_not_closed"
  | "posting_not_taken_down"
  | "posting_takedown_review_not_pending"
  | "posting_takedown_review_pending"
  | "posting_takedown_review_required"
  | "publish_failed_schedule_manually"
  | "representative_vacant"
  | "takedown_review_required"
  | "term_not_active"
  | "the_posting_is_not_a_draft_with_a_free_slot_and_a_future_deadline"
  | "the_slots_cannot_fall_below_the_filled_slots";

export class InternshipConflictError extends Data.TaggedError(
  "InternshipConflictError"
)<{
  readonly reason: InternshipConflictReason;
  readonly transient: false;
}> {}

export const internshipConflictError = (reason: InternshipConflictReason) =>
  new InternshipConflictError({ reason, transient: false });
