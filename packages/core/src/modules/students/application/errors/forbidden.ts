import { Data } from "effect";

export type StudentForbiddenReason = "action_not_allowed";

export class StudentForbiddenError extends Data.TaggedError(
  "StudentForbiddenError"
)<{
  readonly reason: StudentForbiddenReason;
  readonly transient: false;
}> {}

export const studentForbiddenError = (reason: StudentForbiddenReason) =>
  new StudentForbiddenError({ reason, transient: false });
