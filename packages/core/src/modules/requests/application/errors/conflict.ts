import { Data } from "effect";

export type RequestConflictReason =
  | "concerns_cannot_be_withdrawn_in_this_portal_yet"
  | "concerns_cannot_be_withdrawn_in_this_portal_yet_contact_the_ojt_office_or_your_a"
  | "privacy_requests_cannot_be_withdrawn_here"
  | "your_placement_is_not_available_for_this_request"
  | "that_request_type_is_not_available_for_your_placement_now"
  | "you_already_have_a_pending_request_of_this_type_with_the_same_explanation"
  | "privacy_requests_cannot_be_withdrawn_here_contact_the_data_protection_office"
  | "request_already_final";

export class RequestConflictError extends Data.TaggedError(
  "RequestConflictError"
)<{
  readonly reason: RequestConflictReason;
  readonly transient: false;
}> {}

export const requestConflictError = (reason: RequestConflictReason) =>
  new RequestConflictError({ reason, transient: false });
