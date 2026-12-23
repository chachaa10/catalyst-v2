import { Data } from "effect";

export type AcademicsForbiddenReason =
  | "action_not_allowed"
  | "adviser_scope_denied"
  | "program_target_adviser_only";

export class AcademicsForbiddenError extends Data.TaggedError(
  "AcademicsForbiddenError"
)<{
  readonly reason: AcademicsForbiddenReason;
  readonly transient: false;
}> {}

export const academicsForbiddenError = (reason: AcademicsForbiddenReason) =>
  new AcademicsForbiddenError({ reason, transient: false });
