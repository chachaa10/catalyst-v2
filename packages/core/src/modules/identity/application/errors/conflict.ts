import { Data } from "effect";

export type IdentityConflictReason =
  | "an_account_with_this_email_already_exists"
  | "an_invitation_for_this_email_already_waits"
  | "terms_changed"
  | "this_account_is_already_active"
  | "this_account_is_already_deactivated"
  | "this_role_is_already_active"
  | "an_active_admin_already_exists"
  | "you_cannot_deactivate_the_last_active_admin"
  | "you_cannot_deactivate_the_last_active_auditor";

export class IdentityConflictError extends Data.TaggedError(
  "IdentityConflictError"
)<{
  readonly reason: IdentityConflictReason;
  readonly transient: false;
}> {}

export const identityConflictError = (reason: IdentityConflictReason) =>
  new IdentityConflictError({ reason, transient: false });
