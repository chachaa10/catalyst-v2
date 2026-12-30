import { Data } from "effect";

export type ReportingValidationReason = "choose_a_placement_state";

export class ReportingValidationError extends Data.TaggedError(
  "ReportingValidationError"
)<{
  readonly reason: ReportingValidationReason;
  readonly transient: false;
}> {}

export const reportingValidationError = (reason: ReportingValidationReason) =>
  new ReportingValidationError({ reason, transient: false });
