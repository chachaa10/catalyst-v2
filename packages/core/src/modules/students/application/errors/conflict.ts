import { Data } from "effect";

export type StudentConflictReason =
  | "this_email_is_already_in_use"
  | "this_email_or_student_id_is_already_in_use"
  | "this_student_id_already_exists";

export class StudentConflictError extends Data.TaggedError(
  "StudentConflictError"
)<{
  readonly reason: StudentConflictReason;
  readonly transient: false;
}> {}

export const studentConflictError = (reason: StudentConflictReason) =>
  new StudentConflictError({ reason, transient: false });
