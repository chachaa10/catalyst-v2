import type { AuditRepository as AuditRepositoryKey } from "./application/ports/audit-repository";

export { AuditRepository } from "./application/ports/audit-repository";

export type AuditRepositoryPort = typeof AuditRepositoryKey.Service;

export {
  archiveOldAuditRows,
  auditForTarget,
  listAudit,
} from "./application/read-audit";

export { recordAuditEvent, recordSensitiveRead } from "./application/recording";

export type { SensitiveReadInput } from "./application/recording";

export type {
  AuditFilter,
  AuditInput,
  AuditMetadata,
  AuditOutcome,
  AuditPage,
  AuditRow,
  AuditSensitiveRead,
  AuditTargetType,
} from "./domain/audit";

export {
  auditOutcomes,
  auditReasonMaxLength,
  auditSensitiveReads,
  auditTargetTypes,
  trimReason,
} from "./domain/audit";

export {
  appendAuditRow,
  toAuditRow,
} from "./persistence/prisma-audit-repository";

export type { AuditClient } from "./persistence/prisma-audit-repository";
