import { Data } from "effect";

export type OjtRecordsDatabaseReason =
  | "authorize"
  | "delete_draft"
  | "delete_journal_entry"
  | "delete_note"
  | "discard_time_record"
  | "read_journal_entries"
  | "read_journal_notes"
  | "read_notes"
  | "read_ojt_records"
  | "read_placement"
  | "read_placement_records"
  | "read_report_history"
  | "read_reports"
  | "read_signed_reports"
  | "read_time_records"
  | "read_weekly_report"
  | "read_weekly_reports"
  | "save_draft"
  | "save_journal_entry"
  | "save_note"
  | "save_report_decision"
  | "save_report_draft"
  | "save_time_record"
  | "submit_report"
  | "confirm_moa_coverage"
  | "create_hold"
  | "create_moa_coverage"
  | "create_overtime_authorization"
  | "decide_overtime_authorization"
  | "decide_overtime"
  | "record_pef"
  | "confirm_completion"
  | "record_certificate"
  | "read_work_records"
  | "release_credit"
  | "review_moa_proposal"
  | "release_hold"
  | "submit_overtime"
  | "submit_signed_report"
  | "submit_time_record";

export class OjtRecordsDatabaseError extends Data.TaggedError(
  "OjtRecordsDatabaseError"
)<{
  readonly cause?: unknown;
  readonly reason: OjtRecordsDatabaseReason;
  readonly transient: true;
}> {}

export const ojtRecordsDatabaseError = (
  reason: OjtRecordsDatabaseReason,
  cause?: unknown
) =>
  new OjtRecordsDatabaseError({
    reason,
    transient: true,
    cause,
  });
