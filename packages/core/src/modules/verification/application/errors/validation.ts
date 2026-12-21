import { Data } from "effect";

export type VerificationValidationReason =
  | "attach_at_least_one_evidence_file"
  | "attach_only_your_own_evidence_files"
  | "attach_too_many_evidence_files"
  | "choose_an_company_manager"
  | "choose_an_company_manager_account"
  | "choose_the_evidence_files_again"
  | "missing_revision"
  | "the_account_holds_no_company_scope"
  | "the_case_already_holds_this_company_manager"
  | "the_reason_is_needed"
  | "the_reviewer_account_is_invalid"
  | "the_submitting_account_is_invalid"
  | "write_a_reason_with_5_characters_or_more";

export class VerificationValidationError extends Data.TaggedError(
  "VerificationValidationError"
)<{
  readonly reason: VerificationValidationReason;
  readonly transient: false;
}> {}

export const verificationValidationError = (
  reason: VerificationValidationReason
) => new VerificationValidationError({ reason, transient: false });
