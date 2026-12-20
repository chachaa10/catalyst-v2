import { Data } from "effect";

export type PlacementConflictReason =
  | "announcement_file_infected"
  | "announcement_not_active"
  | "clearance_already_exists"
  | "clearance_no_pending_copy"
  | "clearance_revision_newer"
  | "external_account_inactive_confirmation"
  | "external_company_edit_locked"
  | "external_company_unavailable"
  | "external_company_verification_invalid"
  | "external_concurrent_confirmation"
  | "external_draft_only_discardable"
  | "external_file_infected_download"
  | "external_not_enrolled_active_term"
  | "external_ongoing_placement_blocks_registration"
  | "external_ongoing_placement_exists"
  | "external_ongoing_registration_exists"
  | "external_other_registration_in_progress"
  | "external_program_inactive_confirmation"
  | "external_proof_no_longer_valid"
  | "external_proof_save_infected"
  | "external_request_already_confirmed"
  | "external_request_locked_change"
  | "external_request_locked_submit"
  | "external_request_not_awaiting_confirmation"
  | "external_withdraw_locked"
  | "file_not_ready_review"
  | "notice_closed"
  | "pef_hours_gate"
  | "pef_unavailable"
  | "placement_adviser_unchanged"
  | "placement_not_active_end"
  | "placement_not_active_move"
  | "placement_offer_not_accepted"
  | "student_no_active_enrollment"
  | "template_file_not_ready";

export interface PlacementConflictOptions {
  readonly gate?: "hours_short" | "hours_target_missing" | undefined;
  readonly latestRevision?: number | undefined;
  readonly recordedMinutes?: number | undefined;
}

export class PlacementConflictError extends Data.TaggedError(
  "PlacementConflictError"
)<{
  readonly gate?: "hours_short" | "hours_target_missing" | undefined;
  readonly latestRevision?: number | undefined;
  readonly reason: PlacementConflictReason;
  readonly recordedMinutes?: number | undefined;
  readonly transient: false;
}> {}

export const placementConflictError = (
  reason: PlacementConflictReason,
  options: PlacementConflictOptions = {}
) =>
  new PlacementConflictError({
    reason,
    transient: false,
    gate: options.gate,
    latestRevision: options.latestRevision,
    recordedMinutes: options.recordedMinutes,
  });
