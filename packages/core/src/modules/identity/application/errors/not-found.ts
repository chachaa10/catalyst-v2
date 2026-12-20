import { Data } from "effect";

export type IdentityNotFoundReason =
  | "account_not_found"
  | "that_session_is_no_longer_active"
  | "user_not_found";

export class IdentityNotFoundError extends Data.TaggedError(
  "IdentityNotFoundError"
)<{
  readonly reason: IdentityNotFoundReason;
  readonly transient: false;
}> {}

export const identityNotFoundError = (reason: IdentityNotFoundReason) =>
  new IdentityNotFoundError({ reason, transient: false });
