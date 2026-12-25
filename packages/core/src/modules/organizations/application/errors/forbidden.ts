import { Data } from "effect";

export type OrganizationsForbiddenReason =
  | "action_not_allowed"
  | "active_employer_only"
  | "active_membership_required"
  | "active_representative_required"
  | "company_account_only"
  | "company_deletion_not_allowed"
  | "employer_account_only";

export class OrganizationsForbiddenError extends Data.TaggedError(
  "OrganizationsForbiddenError"
)<{
  readonly reason: OrganizationsForbiddenReason;
  readonly transient: false;
}> {}

export const organizationsForbiddenError = (
  reason: OrganizationsForbiddenReason
) => new OrganizationsForbiddenError({ reason, transient: false });
