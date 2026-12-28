import type {
  RequirementBlockedReason,
  RequirementFileProblemKind,
} from "@core/modules/requirements/domain/requirements-view";
import { Data } from "effect";

export type RequirementsValidationReason =
  | "choose_file_again"
  | "choose_uploaded_file_again"
  | "choose_your_uploaded_file_again"
  | "draft_file_required"
  | "file_empty"
  | "file_failed_safety_check"
  | "file_infected_scan"
  | "file_problem"
  | "file_too_large"
  | "file_type_invalid"
  | "folder_draft_field_too_long"
  | "folder_draft_missing"
  | "folder_file_choose_again"
  | "folder_file_missing"
  | "folder_file_not_owned"
  | "folder_item_file_problem"
  | "folder_not_ready"
  | "folder_nothing_to_submit"
  | "folder_revision_file_missing"
  | "notes_too_long"
  | "review_reason_too_short"
  | "revision_file_required"
  | "submission_mode_invalid"
  | "student_record_missing"
  | "student_record_not_found"
  | "template_version_invalid";

export interface RequirementsValidationFields {
  readonly allowedFormatsLabel?: string | undefined;
  readonly field?: string | undefined;
  readonly fileProblem?: RequirementFileProblemKind | undefined;
  readonly label?: string | undefined;
  readonly reasons?: readonly RequirementBlockedReason[] | undefined;
}

export class RequirementsValidationError extends Data.TaggedError(
  "RequirementsValidationError"
)<{
  readonly allowedFormatsLabel?: string | undefined;
  readonly field?: string | undefined;
  readonly fileProblem?: RequirementFileProblemKind | undefined;
  readonly label?: string | undefined;
  readonly reason: RequirementsValidationReason;
  readonly reasons?: readonly RequirementBlockedReason[] | undefined;
  readonly transient: false;
}> {}

export const requirementsValidationError = (
  reason: RequirementsValidationReason,
  fields: RequirementsValidationFields = {}
) =>
  new RequirementsValidationError({
    allowedFormatsLabel: fields.allowedFormatsLabel,
    field: fields.field,
    fileProblem: fields.fileProblem,
    label: fields.label,
    reason,
    reasons: fields.reasons,
    transient: false,
  });
