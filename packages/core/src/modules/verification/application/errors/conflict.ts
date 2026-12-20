import { Data } from "effect";

export type VerificationConflictReason =
  | "an_active_company_membership_is_needed_to_act_for_the_company"
  | "the_case_is_not_rejected"
  | "the_case_is_not_submitted"
  | "the_request_covers_another_representative"
  | "the_request_holds_another_copy_reload_the_request_before_you_decide"
  | "this_request_holds_a_decision_reload_the_request_to_read_the_check";

export class VerificationConflictError extends Data.TaggedError(
  "VerificationConflictError"
)<{
  readonly reason: VerificationConflictReason;
  readonly transient: false;
}> {}

export const verificationConflictError = (reason: VerificationConflictReason) =>
  new VerificationConflictError({ reason, transient: false });
