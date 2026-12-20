import { Data } from "effect";

export type RequestForbiddenReason =
  | "action_not_allowed"
  | "this_area_belongs_to_the_student_account";

export class RequestForbiddenError extends Data.TaggedError(
  "RequestForbiddenError"
)<{
  readonly reason: RequestForbiddenReason;
  readonly transient: false;
}> {}

export const requestForbiddenError = (reason: RequestForbiddenReason) =>
  new RequestForbiddenError({ reason, transient: false });
