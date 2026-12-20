import { Data } from "effect";

export type IdentityForbiddenReason =
  | "action_not_allowed"
  | "only_an_admin_can_assign_roles"
  | "you_do_not_have_permission_for_this_action";

export class IdentityForbiddenError extends Data.TaggedError(
  "IdentityForbiddenError"
)<{
  readonly reason: IdentityForbiddenReason;
  readonly transient: false;
}> {}

export const identityForbiddenError = (reason: IdentityForbiddenReason) =>
  new IdentityForbiddenError({ reason, transient: false });
