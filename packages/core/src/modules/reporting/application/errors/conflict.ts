import { Data } from "effect";

export type ReportingConflictReason = "the_request_already_has_a_decision";

export class ReportingConflictError extends Data.TaggedError(
  "ReportingConflictError"
)<{
  readonly reason: ReportingConflictReason;
  readonly transient: false;
}> {}

export const reportingConflictError = (reason: ReportingConflictReason) =>
  new ReportingConflictError({ reason, transient: false });
