import { Data } from "effect";

export type RequestValidationReason =
  | "a_concern_can_be_submitted_when_you_have_a_placement_company_on_record_contact_the_ojt_office"
  | "check_the_request_and_try_again"
  | "the_student_record_is_missing"
  | "the_placement_record_is_missing"
  | "choose_a_company_from_your_placement_records"
  | "you_do_not_have_a_current_placement_to_change_contact_your_adviser_or_the_ojt_of";

export class RequestInputValidationError extends Data.TaggedError(
  "RequestInputValidationError"
)<{
  readonly reason: RequestValidationReason;
  readonly transient: false;
}> {}

export const requestValidationError = (reason: RequestValidationReason) =>
  new RequestInputValidationError({ reason, transient: false });
