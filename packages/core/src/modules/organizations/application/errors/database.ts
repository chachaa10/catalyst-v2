import { Data } from "effect";

export type OrganizationsDatabaseReason =
  | "authorize"
  | "create_company"
  | "decide_company"
  | "decide_membership"
  | "institution_missing"
  | "read_account"
  | "read_companies"
  | "read_company"
  | "read_memberships"
  | "read_membership"
  | "read_placements"
  | "request_membership"
  | "resubmit_company";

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
