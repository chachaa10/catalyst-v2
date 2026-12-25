import { Data } from "effect";

export type VerificationDatabaseReason =
  | "authorize"
  | "could_not_assign_the_case"
  | "could_not_assign_the_request"
  | "could_not_claim_the_request"
  | "could_not_close_the_cases"
  | "could_not_complete_the_action"
  | "could_not_decide_the_request"
  | "could_not_declare_the_conflict"
  | "could_not_read_cases"
  | "could_not_read_the_case"
  | "could_not_read_the_clearance"
  | "could_not_read_the_company_manager_accounts"
  | "could_not_read_the_evidence_file"
  | "could_not_read_the_request"
  | "could_not_read_the_requests"
  | "could_not_read_the_review_request"
  | "could_not_reassign_the_case"
  | "could_not_reopen_the_case"
  | "could_not_submit_the_evidence";

export class VerificationDatabaseError extends Data.TaggedError(
  "VerificationDatabaseError"
)<{
  readonly cause?: unknown;
  readonly reason: VerificationDatabaseReason;
  readonly transient: true;
}> {}

export const verificationDatabaseError = (
  reason: VerificationDatabaseReason,
  cause?: unknown
) => new VerificationDatabaseError({ cause, reason, transient: true });
