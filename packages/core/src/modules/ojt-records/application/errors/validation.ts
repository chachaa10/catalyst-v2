import { Data } from "effect";

export type OjtRecordsValidationReason =
  | "file_choose_again"
  | "file_infected_scan"
  | "file_not_owned"
  | "future_date_invalid"
  | "hash_mismatch"
  | "journal_body_required"
  | "journal_body_too_long"
  | "journal_entry_date_invalid"
  | "journal_entry_date_future"
  | "journal_entry_invalid"
  | "journal_note_body_required"
  | "journal_note_body_too_long"
  | "journal_note_date_invalid"
  | "journal_note_invalid"
  | "narrative_report_required"
  | "placement_record_address_invalid"
  | "placement_record_missing"
  | "reason_too_short"
  | "signed_minutes_required"
  | "signed_minutes_too_large"
  | "signed_report_required"
  | "student_record_missing"
  | "time_after_completion"
  | "time_before_start"
  | "time_break_negative"
  | "time_break_too_large"
  | "time_end_after_start"
  | "time_end_invalid"
  | "time_excess_explanation"
  | "time_future_overnight"
  | "time_interval_end_invalid"
  | "time_interval_order"
  | "time_interval_start_invalid"
  | "time_interval_unfinished"
  | "time_intervals_limit"
  | "time_intervals_overlap"
  | "time_intervals_required"
  | "time_midnight_multiple"
  | "time_midnight_not_last"
  | "time_off_schedule_explanation"
  | "time_overnight_edit"
  | "time_record_invalid"
  | "time_start_invalid"
  | "time_work_date_invalid"
  | "war_accomplishment_missing"
  | "war_accomplishment_too_short"
  | "war_acknowledgment_required"
  | "war_content_hash_stale"
  | "war_day_accomplishment_required"
  | "war_day_date_required"
  | "war_day_minutes_invalid"
  | "war_day_outside_week"
  | "war_day_range_order"
  | "war_day_range_outside"
  | "war_day_range_overlap"
  | "war_days_required"
  | "war_draft_invalid"
  | "war_hash_invalid"
  | "war_report_content_hash_changed"
  | "war_report_day_outside_week"
  | "war_report_invalid"
  | "war_report_time_records_draft"
  | "war_report_time_records_missing"
  | "war_sign_invalid"
  | "war_signed_pdf_invalid"
  | "war_time_records_draft"
  | "war_time_records_missing"
  | "war_week_invalid_save"
  | "war_week_invalid_submit"
  | "war_week_outside_authorized"
  | "war_week_start_required"
  | "war_week_total_too_large"
  | "moa_covered_from_required"
  | "moa_covered_until_before_from"
  | "export_too_large"
  | "pef_invalid"
  | "certificate_invalid"
  | "moa_notarized_required"
  | "moa_reference_or_document_required"
  | "hold_dates_invalid"
  | "hold_reason_too_short"
  | "overtime_dates_invalid"
  | "overtime_limit_invalid"
  | "overtime_reason_too_short"
  | "overtime_document_required";

export interface OjtRecordsValidationIssue {
  readonly field?: string | undefined;
  readonly params?: Readonly<Record<string, number | string>> | undefined;
  readonly reason: OjtRecordsValidationReason;
}

export class OjtRecordsValidationError extends Data.TaggedError(
  "OjtRecordsValidationError"
)<{
  readonly field?: string | undefined;
  readonly issues?: readonly OjtRecordsValidationIssue[] | undefined;
  readonly params?: Readonly<Record<string, number | string>> | undefined;
  readonly reason: OjtRecordsValidationReason;
  readonly transient: false;
}> {}

export const ojtRecordsValidationError = (
  reason: OjtRecordsValidationReason,
  options: {
    readonly field?: string | undefined;
    readonly issues?: readonly OjtRecordsValidationIssue[] | undefined;
    readonly params?: Readonly<Record<string, number | string>> | undefined;
  } = {}
) =>
  new OjtRecordsValidationError({
    reason,
    transient: false,
    field: options.field,
    issues: options.issues,
    params: options.params,
  });
