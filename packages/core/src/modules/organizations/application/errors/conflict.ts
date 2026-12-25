import { Data } from "effect";

export type OrganizationsConflictReason =
  | "company_already_archived"
  | "company_already_held"
  | "company_archival_blocked"
  | "company_decision_invalid"
  | "company_not_archived"
  | "company_not_rejected"
  | "employer_holds_another_company"
  | "membership_claim_pending"
  | "membership_decision_invalid";

export class OrganizationsConflictError extends Data.TaggedError(
  "OrganizationsConflictError"
)<{
  readonly companyName?: string | undefined;
  readonly reason: OrganizationsConflictReason;
  readonly transient: false;
}> {}

export const organizationsConflictError = (
  reason: OrganizationsConflictReason,
  companyName?: string
) =>
  new OrganizationsConflictError({
    companyName,
    reason,
    transient: false,
  });
