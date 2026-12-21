import { Data } from "effect";

export type StudentNotFoundReason =
  | "student_not_found"
  | "student_record_not_found"
  | "the_photo_is_not_available";

export class StudentNotFoundError extends Data.TaggedError(
  "StudentNotFoundError"
)<{
  readonly reason: StudentNotFoundReason;
  readonly transient: false;
}> {}

export const studentNotFoundError = (reason: StudentNotFoundReason) =>
  new StudentNotFoundError({ reason, transient: false });
