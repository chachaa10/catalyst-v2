import { Data } from "effect";

export type RequestNotFoundReason =
  | "student_record_not_found"
  | "the_concern_is_not_available"
  | "the_request_is_not_available";

export class RequestNotFoundError extends Data.TaggedError(
  "RequestNotFoundError"
)<{
  readonly reason: RequestNotFoundReason;
  readonly transient: false;
}> {}

export const requestNotFoundError = (reason: RequestNotFoundReason) =>
  new RequestNotFoundError({ reason, transient: false });
