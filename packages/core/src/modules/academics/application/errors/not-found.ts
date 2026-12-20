import { Data } from "effect";

export type AcademicsNotFoundReason =
  | "adviser"
  | "course"
  | "program"
  | "program_unknown"
  | "section"
  | "section_course"
  | "section_course_unknown"
  | "section_unknown"
  | "student"
  | "term"
  | "term_unknown";

export class AcademicsNotFoundError extends Data.TaggedError(
  "AcademicsNotFoundError"
)<{
  readonly reason: AcademicsNotFoundReason;
  readonly transient: false;
}> {}

export const academicsNotFoundError = (reason: AcademicsNotFoundReason) =>
  new AcademicsNotFoundError({ reason, transient: false });
