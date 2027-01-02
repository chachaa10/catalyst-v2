import type { AuditRepository as AuditRepositoryKey } from "./application/ports/audit-repository";

export { AuditRepository } from "./application/ports/audit-repository";

export type AuditRepositoryPort = typeof AuditRepositoryKey.Service;

export {
  AuditDatabaseError,
  AuditForbiddenError,
  auditDatabaseError,
  auditErrorFromIdentity,
  auditForbiddenError,
  isAuditError,
} from "./application/audit-errors";

export type {
  AuditDatabaseReason,
  AuditError,
  AuditForbiddenReason,
} from "./application/audit-errors";

export { auditForTarget, listAudit } from "./application/read-audit";

export {
  recordAuditEvent,
  recordAuditEvents,
  recordSensitiveRead,
} from "./application/recording";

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
  adminAuditAccessOnlyTargetTypes,
  adminAuditFilterDenied,
  adminAuditRow,
  adminAuditTargetTypes,
  adminAuditVisibility,
  isAdminAuditAction,
  isAdminAuditRowVisible,
  isAdminAuditTargetType,
  sanitizeAdminAuditMetadata,
  sanitizeAdminAuditReason,
} from "./domain/admin-audit";

export type { AdminAuditVisibility } from "./domain/admin-audit";

export { toAuditRow } from "./persistence/audit-row-mappers";

export { exportAudit } from "./application/export-audit";
