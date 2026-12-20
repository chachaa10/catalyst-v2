import type { AuditInput } from "@core/modules/audit/audit.public";
import type { AuditOutcome } from "@core/modules/verification/application/audit-outcome";

export const audited = <T>(value: T, auditEvents: readonly AuditInput[]) =>
  ({
    auditEvents,
    value,
  }) satisfies AuditOutcome<T>;
