import { Data } from "effect";

export type IdentityDatabaseReason =
  | "authorize"
  | "could_not_assign_the_role"
  | "could_not_change_the_account"
  | "could_not_count_the_admins"
  | "could_not_create_the_invitation"
  | "could_not_publish_the_permissions"
  | "could_not_read_the_account"
  | "could_not_read_the_account_security"
  | "could_not_read_the_permissions"
  | "could_not_read_the_role_assignment"
  | "could_not_read_the_role_grant"
  | "could_not_read_the_staff_account_state"
  | "could_not_read_the_staff_accounts"
  | "could_not_read_the_terms"
  | "could_not_read_the_user"
  | "could_not_record_terms_acceptance"
  | "could_not_save_the_permissions"
  | "could_not_sign_out_the_other_sessions"
  | "could_not_sign_out_the_session"
  | "could_not_write_the_denial_row";

export class IdentityDatabaseError extends Data.TaggedError(
  "IdentityDatabaseError"
)<{
  readonly cause?: unknown;
  readonly reason: IdentityDatabaseReason;
  readonly transient: true;
}> {}

export const identityDatabaseError = (
  reason: IdentityDatabaseReason,
  cause?: unknown
) => new IdentityDatabaseError({ cause, reason, transient: true });
