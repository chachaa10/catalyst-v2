import { Data } from "effect";

export type PlacementDatabaseReason =
  | "acknowledge_announcement"
  | "authorize"
  | "check_ongoing_registration"
  | "check_placement"
  | "confirm_external_placement"
  | "discard_draft"
  | "post_notice"
  | "publish_template"
  | "read_account_key"
  | "read_adviser_placements"
  | "read_adviser_queue"
  | "read_advisers"
  | "read_announcement"
  | "read_announcement_file"
  | "read_announcements"
  | "read_external_requests"
  | "read_folders"
  | "read_notice"
  | "read_notices"
  | "read_placement"
  | "read_placements"
  | "read_proof_file"
  | "read_registration_request"
  | "read_report_history"
  | "read_schedule"
  | "read_section_courses"
  | "read_signed_revisions"
  | "read_signed_weeks"
  | "read_template"
  | "read_templates"
  | "read_uploaded_file"
  | "read_verified_company"
  | "read_weekly_report"
  | "reassign_adviser"
  | "record_proof"
  | "remove_notice"
  | "save_acceptance_evidence"
  | "save_company_details"
  | "save_draft"
  | "save_folder_check"
  | "save_internship_details"
  | "save_notice"
  | "save_supervisor_details"
  | "search_verified_companies"
  | "submit_folder"
  | "submit_registration"
  | "withdraw_request"
  | "write_placement";

export class PlacementDatabaseError extends Data.TaggedError(
  "PlacementDatabaseError"
)<{
  readonly cause?: unknown;
  readonly reason: PlacementDatabaseReason;
  readonly transient: true;
}> {}

export const placementDatabaseError = (
  reason: PlacementDatabaseReason,
  cause?: unknown
) =>
  new PlacementDatabaseError({
    reason,
    transient: true,
    cause,
  });
