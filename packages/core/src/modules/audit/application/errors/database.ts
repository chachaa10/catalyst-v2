import { Data } from "effect";

export type AuditDatabaseReason =
  | "append_audit_row"
  | "archive_audit_rows"
  | "authorize"
  | "read_audit_target"
  | "read_audit_trail";

export class AuditDatabaseError extends Data.TaggedError("AuditDatabaseError")<{
  readonly cause?: unknown;
  readonly reason: AuditDatabaseReason;
  readonly transient: true;
}> {}

export const auditDatabaseError = (
  reason: AuditDatabaseReason,
  cause?: unknown
) => new AuditDatabaseError({ cause, reason, transient: true });
