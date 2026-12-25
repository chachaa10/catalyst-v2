import { Data } from "effect";

export type InternshipForbiddenReason =
  | "action_not_allowed"
  | "company_review_missing"
  | "company_review_open"
  | "company_review_rejected"
  | "company_review_returned"
  | "company_suspended"
  | "evidence_restricted"
  | "internship_discovery_belongs_to_the_student_account"
  | "membership_inactive"
  | "recruitment_not_allowed"
  | "representative_review_missing"
  | "representative_review_open"
  | "representative_review_rejected"
  | "representative_review_returned"
  | "representative_vacant"
  | "the_posting_belongs_to_another_company";

export class InternshipForbiddenError extends Data.TaggedError(
  "InternshipForbiddenError"
)<{
  readonly reason: InternshipForbiddenReason;
  readonly transient: false;
}> {}

export const internshipForbiddenError = (reason: InternshipForbiddenReason) =>
  new InternshipForbiddenError({ reason, transient: false });
