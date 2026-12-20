import { Data } from "effect";

export type RequirementsConflictReason =
  | "already_approved"
  | "already_submitted_review"
  | "approved_cannot_remove"
  | "approved_cannot_replace"
  | "draft_not_open"
  | "file_already_submitted"
  | "file_not_open"
  | "file_not_ready"
  | "file_under_review"
  | "folder_already_submitted"
  | "folder_awaiting_check"
  | "folder_item_superseded"
  | "folder_item_waived"
  | "folder_placement_missing"
  | "folder_placement_required"
  | "hours_gate_locked"
  | "hours_target_missing"
  | "no_draft"
  | "placement_closed"
  | "placement_required"
  | "rejected_cannot_remove"
  | "rejected_cannot_replace"
  | "remove_not_allowed"
  | "requirement_already_submitted"
  | "requirement_locked"
  | "requirement_superseded"
  | "requirement_waived"
  | "revision_file_only_removable"
  | "submit_not_allowed"
  | "submit_not_allowed_status"
  | "submit_rejected_file"
  | "submitted_cannot_remove"
  | "template_locked"
  | "template_not_ready";

export class RequirementsConflictError extends Data.TaggedError(
  "RequirementsConflictError"
)<{
  readonly approvedMinutes?: number | undefined;
  readonly label?: string | undefined;
  readonly reason: RequirementsConflictReason;
  readonly targetMinutes?: number | undefined;
  readonly transient: false;
}> {}

export const requirementsConflictError = (
  reason: RequirementsConflictReason,
  fields: {
    readonly approvedMinutes?: number | undefined;
    readonly label?: string | undefined;
    readonly targetMinutes?: number | undefined;
  } = {}
) =>
  new RequirementsConflictError({
    approvedMinutes: fields.approvedMinutes,
    label: fields.label,
    reason,
    targetMinutes: fields.targetMinutes,
    transient: false,
  });
