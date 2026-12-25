import { Data } from "effect";

export type VerificationForbiddenReason =
  | "action_not_allowed"
  | "company_review_missing"
  | "company_review_open"
  | "company_review_rejected"
  | "company_review_returned"
  | "company_suspended"
  | "evidence_restricted"
  | "membership_inactive"
  | "only_a_company_manager_can_claim_a_request"
  | "only_a_company_manager_can_decide_a_request"
  | "only_a_company_manager_can_declare_a_conflict"
  | "only_an_admin_can_assign_a_request"
  | "only_the_company_manager_can_read_the_review_evidence"
  | "recruitment_is_not_allowed"
  | "recruitment_not_allowed"
  | "representative_review_missing"
  | "representative_review_open"
  | "representative_review_rejected"
  | "representative_review_returned"
  | "representative_vacant";

export class VerificationForbiddenError extends Data.TaggedError(
  "VerificationForbiddenError"
)<{
  readonly reason: VerificationForbiddenReason;
  readonly transient: false;
}> {}

export const verificationForbiddenError = (
  reason: VerificationForbiddenReason
) => new VerificationForbiddenError({ reason, transient: false });
