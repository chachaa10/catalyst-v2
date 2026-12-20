import { Data } from "effect";

export type InternshipConflictReason =
  | "a_closed_posting_does_not_change"
  | "a_posting_reopens_before_its_deadline_while_the_term_is_active"
  | "close_the_posting_and_open_a_new_one_after_the_first_application"
  | "deadline_passed"
  | "free_slot_missing"
  | "not_a_draft"
  | "only_a_published_posting_closes"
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
