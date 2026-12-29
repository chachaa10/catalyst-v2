import { Data } from "effect";

export type AuditForbiddenReason =
  | "action_not_allowed"
  | "export_reason_required";

export class AuditForbiddenError extends Data.TaggedError(
  "AuditForbiddenError"
)<{
  readonly reason: AuditForbiddenReason;
  readonly transient: false;
}> {}

export const auditForbiddenError = (reason: AuditForbiddenReason) =>
  new AuditForbiddenError({ reason, transient: false });
