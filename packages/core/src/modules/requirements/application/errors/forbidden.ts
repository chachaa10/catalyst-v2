import { Data } from "effect";

export type RequirementsForbiddenReason =
  | "action_not_allowed"
  | "discard_file_not_owned"
  | "file_not_owned"
  | "student_account_only";

export class RequirementsForbiddenError extends Data.TaggedError(
  "RequirementsForbiddenError"
)<{
  readonly reason: RequirementsForbiddenReason;
  readonly transient: false;
}> {}

export const requirementsForbiddenError = (
  reason: RequirementsForbiddenReason
) => new RequirementsForbiddenError({ reason, transient: false });
