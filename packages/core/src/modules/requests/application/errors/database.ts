import { Data } from "effect";

export type RequestDatabaseReason =
  | "authorize"
  | "could_not_load_the_request_options"
  | "could_not_read_the_clearance"
  | "could_not_read_the_concern"
  | "could_not_read_the_request"
  | "could_not_read_your_account_record"
  | "could_not_read_your_placement"
  | "could_not_read_your_requests"
  | "could_not_submit_the_concern"
  | "could_not_submit_the_correction_request"
  | "could_not_submit_the_placement_request"
  | "could_not_verify_the_email_address"
  | "could_not_withdraw_the_request";

export class RequestDatabaseError extends Data.TaggedError(
  "RequestDatabaseError"
)<{
  readonly cause?: unknown;
  readonly reason: RequestDatabaseReason;
  readonly transient: true;
}> {}

export const requestDatabaseError = (
  reason: RequestDatabaseReason,
  cause?: unknown
) => new RequestDatabaseError({ cause, reason, transient: true });
