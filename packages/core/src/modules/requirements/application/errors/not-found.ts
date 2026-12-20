import { Data } from "effect";

export type RequirementsNotFoundReason =
  | "placement"
  | "requirement"
  | "submission"
  | "template";

export class RequirementsNotFoundError extends Data.TaggedError(
  "RequirementsNotFoundError"
)<{
  readonly reason: RequirementsNotFoundReason;
  readonly transient: false;
}> {}

export const requirementsNotFoundError = (reason: RequirementsNotFoundReason) =>
  new RequirementsNotFoundError({ reason, transient: false });
