import type { AuditInput } from "@core/modules/audit/audit.public";

export interface AuditOutcome<T> {
  readonly auditEvents: readonly AuditInput[];
  readonly value: T;
}
