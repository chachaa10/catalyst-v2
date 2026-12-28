import { Data } from "effect";

export type OjtRecordsConflictReason =
  | "file_not_ready_review"
  | "journal_duplicate_date"
  | "journal_not_active"
  | "narrative_report_cannot_accept"
  | "narrative_report_cannot_submit"
  | "report_holds_decision"
  | "report_not_active"
  | "report_not_under_review"
  | "report_already_counts"
  | "report_week_overlaps"
  | "signed_copy_adviser_holds"
  | "signed_copy_on_file"
  | "signed_report_already_on_file"
  | "report_on_file_awaits_review"
  | "student_no_active_placement"
  | "time_date_taken"
  | "time_placement_completed"
  | "time_placement_ended"
  | "time_placement_inactive"
  | "time_placement_not_deployed"
  | "time_placement_paused"
  | "time_record_already_submitted"
  | "time_record_locked"
  | "war_before_start"
  | "war_draft_signed_copy_on_file"
  | "war_missing_start"
  | "war_no_placement"
  | "war_placement_completed_or_ended"
  | "war_placement_not_active"
  | "war_placement_not_deployed"
  | "war_placement_paused"
  | "war_report_locked"
  | "gated_progress"
  | "recording_blocked"
  | "moa_coverage_invalid"
  | "hold_not_found"
  | "hold_already_released"
  | "overtime_not_pending"
  | "summary_not_allowed"
  | "war_printed_total_mismatch"
  | "war_rest_day_required";

export interface OjtRecordsConflictOptions {
  readonly gate?: "hours_short" | "hours_target_missing" | undefined;
  readonly parent?:
    | "narrative_report_cannot_accept"
    | "narrative_report_cannot_submit"
    | "war_placement_completed_or_ended"
    | "war_placement_not_active"
    | undefined;
  readonly recordedMinutes?: number | undefined;
  readonly startDate?: string | undefined;
  readonly status?: string | undefined;
}

export class OjtRecordsConflictError extends Data.TaggedError(
  "OjtRecordsConflictError"
)<{
  readonly gate?: "hours_short" | "hours_target_missing" | undefined;
  readonly parent?:
    | "narrative_report_cannot_accept"
    | "narrative_report_cannot_submit"
    | "war_placement_completed_or_ended"
    | "war_placement_not_active"
    | undefined;
  readonly reason: OjtRecordsConflictReason;
  readonly recordedMinutes?: number | undefined;
  readonly startDate?: string | undefined;
  readonly status?: string | undefined;
  readonly transient: false;
}> {}

export const ojtRecordsConflictError = (
  reason: OjtRecordsConflictReason,
  options: OjtRecordsConflictOptions = {}
) =>
  new OjtRecordsConflictError({
    reason,
    transient: false,
    gate: options.gate,
    parent: options.parent,
    recordedMinutes: options.recordedMinutes,
    startDate: options.startDate,
    status: options.status,
  });
