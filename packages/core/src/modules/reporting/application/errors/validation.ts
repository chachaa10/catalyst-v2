import { Data } from "effect";

export type ReportingValidationReason =
  | "add_at_least_10_characters_of_detail"
  | "add_at_least_10_characters_of_reason"
  | "choose_a_placement_state"
  | "choose_a_request_type"
  | "choose_approve_or_reject"
  | "keep_the_action_taken_to_200_characters"
  | "keep_the_detail_to_2000_characters"
  | "keep_the_reason_to_500_characters"
  | "state_the_action_taken";

export class ReportingValidationError extends Data.TaggedError(
  "ReportingValidationError"
)<{
  readonly reason: ReportingValidationReason;
  readonly transient: false;
}> {}

export const reportingValidationError = (reason: ReportingValidationReason) =>
  new ReportingValidationError({ reason, transient: false });
