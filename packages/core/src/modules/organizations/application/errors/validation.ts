import { Data } from "effect";

export type OrganizationsValidationReason =
  | "company_name_address_required"
  | "company_required"
  | "employer_account_invalid"
  | "profile_invalid"
  | "proof_file_missing"
  | "proof_required"
  | "reason_required"
  | "reason_too_long"
  | "reviewer_account_invalid";

export class OrganizationsValidationError extends Data.TaggedError(
  "OrganizationsValidationError"
)<{
  readonly reason: OrganizationsValidationReason;
  readonly transient: false;
}> {}

export const organizationsValidationError = (
  reason: OrganizationsValidationReason
) => new OrganizationsValidationError({ reason, transient: false });
