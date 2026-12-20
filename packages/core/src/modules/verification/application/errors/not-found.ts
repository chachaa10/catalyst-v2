import { Data } from "effect";

export type VerificationNotFoundReason =
  | "case_not_found"
  | "company_not_found"
  | "review_request_not_found"
  | "the_evidence_file_is_not_available"
  | "the_review_request_is_not_available";

export class VerificationNotFoundError extends Data.TaggedError(
  "VerificationNotFoundError"
)<{
  readonly reason: VerificationNotFoundReason;
  readonly transient: false;
}> {}

export const verificationNotFoundError = (reason: VerificationNotFoundReason) =>
  new VerificationNotFoundError({ reason, transient: false });
