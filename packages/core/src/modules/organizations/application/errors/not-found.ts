import { Data } from "effect";

export type OrganizationsNotFoundReason = "company" | "membership";

export class OrganizationsNotFoundError extends Data.TaggedError(
  "OrganizationsNotFoundError"
)<{
  readonly reason: OrganizationsNotFoundReason;
  readonly transient: false;
}> {}

export const organizationsNotFoundError = (
  reason: OrganizationsNotFoundReason
) => new OrganizationsNotFoundError({ reason, transient: false });
