import { Data } from "effect";

export type ApplicationForbiddenReason =
  | "action_not_allowed"
  | "admin_sweep_only"
  | "application_access_revoked"
  | "student_account_only";

export class ApplicationForbiddenError extends Data.TaggedError(
  "ApplicationForbiddenError"
)<{
  readonly reason: ApplicationForbiddenReason;
  readonly transient: false;
}> {}

export const applicationForbiddenError = (reason: ApplicationForbiddenReason) =>
  new ApplicationForbiddenError({ reason, transient: false });
