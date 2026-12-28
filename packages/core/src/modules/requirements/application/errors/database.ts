import { Data } from "effect";

export type RequirementsDatabaseReason =
  | "authorize"
  | "delete_folder_draft"
  | "discard_upload"
  | "read_folder_clearance"
  | "read_folder_draft"
  | "read_requirements"
  | "read_template"
  | "read_upload_file"
  | "remove_draft"
  | "review_requirement"
  | "save_draft"
  | "submit_folder"
  | "submit_requirement";

export class RequirementsDatabaseError extends Data.TaggedError(
  "RequirementsDatabaseError"
)<{
  readonly cause?: unknown;
  readonly reason: RequirementsDatabaseReason;
  readonly transient: true;
}> {}

export const requirementsDatabaseError = (
  reason: RequirementsDatabaseReason,
  cause?: unknown
) => new RequirementsDatabaseError({ cause, reason, transient: true });
