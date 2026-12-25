import { Data } from "effect";

export type OrganizationsDatabaseReason =
  | "authorize"
  | "create_company"
  | "decide_company"
  | "decide_membership"
  | "institution_missing"
  | "archive_company"
  | "complete_evidence_restoration"
  | "read_account"
  | "read_companies"
  | "read_company"
  | "read_company_lifecycle"
  | "read_memberships"
  | "read_membership"
  | "read_placements"
  | "request_membership"
  | "resubmit_company"
  | "restore_company"
  | "update_company_profile";

export class OrganizationsDatabaseError extends Data.TaggedError(
  "OrganizationsDatabaseError"
)<{
  readonly cause?: unknown;
  readonly reason: OrganizationsDatabaseReason;
  readonly transient: true;
}> {}

export const organizationsDatabaseError = (
  reason: OrganizationsDatabaseReason,
  cause?: unknown
) => new OrganizationsDatabaseError({ cause, reason, transient: true });
