import { Data } from "effect";

export type PlacementValidationReason =
  | "announcement_title_too_short"
  | "announcement_title_too_long"
  | "announcement_body_too_short"
  | "announcement_body_too_long"
  | "announcement_ends_at_invalid"
  | "announcement_ends_at_not_after_now"
  | "announcement_acknowledgment_not_required"
  | "announcement_no_changes"
  | "reason_too_short"
  | "reason_too_long"
  | "template_instructions_too_short"
  | "template_instructions_too_long"
  | "template_file_required"
  | "template_file_choose_again"
  | "template_file_not_ready"
  | "template_kind_unknown"
  | "clearance_route_conflict"
  | "clearance_route_missing"
  | "clearance_outside_host_required"
  | "clearance_expected_revision_invalid"
  | "clearance_dates_required"
  | "clearance_end_after_start"
  | "clearance_supervisor_required"
  | "evidence_required"
  | "evidence_not_owned"
  | "evidence_file_invalid"
  | "student_record_missing"
  | "end_reason_required"
  | "effective_date_required"
  | "reassign_adviser_required"
  | "adviser_scope_invalid"
  | "external_company_verified_required"
  | "external_company_details_required"
  | "external_host_evidence_required"
  | "external_evidence_version_required"
  | "external_proof_required"
  | "external_proof_upload_required"
  | "external_proof_not_owned"
  | "external_proof_mime_invalid"
  | "external_proof_infected"
  | "external_proof_infected_save"
  | "external_proof_too_large"
  | "external_proof_name_missing"
  | "external_internship_position_required"
  | "external_internship_responsibilities_required"
  | "external_internship_location_required"
  | "external_internship_schedule_required"
  | "external_date_order_invalid"
  | "external_supervisor_name_required"
  | "external_supervisor_position_required"
  | "external_supervisor_contact_required"
  | "external_supervisor_contact_too_long"
  | "external_student_school_record_internship"
  | "external_student_school_record_company"
  | "external_duplicate_unconfirmed"
  | "external_placement_acknowledgment_required";

export interface PlacementValidationIssue {
  readonly field?: string | undefined;
  readonly reason: PlacementValidationReason;
}

export interface PlacementValidationOptions {
  readonly field?: string | undefined;
  readonly gate?: "hours_short" | "hours_target_missing" | undefined;
  readonly issues?: readonly PlacementValidationIssue[] | undefined;
  readonly kind?: string | undefined;
  readonly recordedMinutes?: number | undefined;
}

export class PlacementValidationError extends Data.TaggedError(
  "PlacementValidationError"
)<{
  readonly field?: string | undefined;
  readonly gate?: "hours_short" | "hours_target_missing" | undefined;
  readonly issues?: readonly PlacementValidationIssue[] | undefined;
  readonly kind?: string | undefined;
  readonly reason: PlacementValidationReason;
  readonly recordedMinutes?: number | undefined;
  readonly transient: false;
}> {}

export const placementValidationError = (
  reason: PlacementValidationReason,
  options: PlacementValidationOptions = {}
) =>
  new PlacementValidationError({
    reason,
    transient: false,
    field: options.field,
    gate: options.gate,
    issues: options.issues,
    kind: options.kind,
    recordedMinutes: options.recordedMinutes,
  });
