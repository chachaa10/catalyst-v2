import { Data } from "effect";

export type ReportingNotFoundReason =
  | "archived_record_not_found"
  | "data_request_not_found"
  | "report_not_found"
  | "student_record_not_found";

export class ReportingNotFoundError extends Data.TaggedError(
  "ReportingNotFoundError"
)<{
  readonly reason: ReportingNotFoundReason;
  readonly transient: false;
}> {}

export const reportingNotFoundError = (reason: ReportingNotFoundReason) =>
  new ReportingNotFoundError({ reason, transient: false });
