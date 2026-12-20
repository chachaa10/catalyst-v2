import { Data } from "effect";

export type IdentityValidationReason =
  | "choose_a_session_to_sign_out"
  | "choose_an_adviser_company_manager_or_admin_role"
  | "enter_a_valid_email"
  | "enter_the_name"
  | "global_scope_does_not_take_a_scope_id"
  | "keep_the_reason_to_500_characters"
  | "role_scope_invalid"
  | "sign_in_again_to_manage_your_sessions"
  | "the_reason_is_needed_use_10_characters_or_more"
  | "the_save_would_lock_out_every_admin"
  | "this_scope_needs_a_scope_id"
  | "unknown_action"
  | "unknown_resource"
  | "use_sign_out_to_end_the_current_session_this_session_cannot_be_signed_out_here"
  | "you_cannot_change_your_own_account";

export class IdentityValidationError extends Data.TaggedError(
  "IdentityValidationError"
)<{
  readonly detail?: string | undefined;
  readonly role?: string | undefined;
  readonly scopeType?: string | undefined;
  readonly reason: IdentityValidationReason;
  readonly transient: false;
}> {}

export interface IdentityValidationFields {
  readonly detail?: string | undefined;
  readonly role?: string | undefined;
  readonly scopeType?: string | undefined;
}

export const identityValidationError = (
  reason: IdentityValidationReason,
  fields: IdentityValidationFields = {}
) =>
  new IdentityValidationError({
    ...fields,
    reason,
    transient: false,
  });
