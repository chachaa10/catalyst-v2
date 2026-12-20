import { Data } from "effect";

export type ReportingDatabaseReason =
  | "archive_audit"
  | "authorize"
  | "read_notices"
  | "could_not_archive_the_placements"
  | "could_not_decide_the_data_request"
  | "could_not_read_the_admin_global_report"
  | "could_not_read_the_admin_queue"
  | "could_not_read_the_archive"
  | "could_not_read_the_archived_record"
  | "could_not_read_the_closed_term"
  | "could_not_read_the_compliance_report"
  | "could_not_read_the_data_requests"
  | "could_not_read_the_engagement_report"
  | "could_not_read_the_ojt_totals"
  | "could_not_read_the_progress_report"
  | "could_not_read_the_workload_report"
  | "could_not_submit_the_data_request"
  | "record_audit"
  | "record_sensitive_read";

export class ReportingDatabaseError extends Data.TaggedError(
  "ReportingDatabaseError"
)<{
  readonly cause?: unknown;
  readonly reason: ReportingDatabaseReason;
  readonly transient: true;
}> {}

export const reportingDatabaseError = (
  reason: ReportingDatabaseReason,
  cause?: unknown
) => new ReportingDatabaseError({ cause, reason, transient: true });
