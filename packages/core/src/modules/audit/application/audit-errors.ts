import { isDatabaseIdentityFailure } from "@core/shared/errors";

import { AuditDatabaseError, auditDatabaseError } from "./errors/database";
import { AuditForbiddenError, auditForbiddenError } from "./errors/forbidden";

export { AuditDatabaseError, auditDatabaseError } from "./errors/database";

export type { AuditDatabaseReason } from "./errors/database";

export { AuditForbiddenError, auditForbiddenError } from "./errors/forbidden";

export type { AuditForbiddenReason } from "./errors/forbidden";

export type AuditError = AuditDatabaseError | AuditForbiddenError;

export const isAuditError = (value: unknown): value is AuditError =>
  value instanceof AuditDatabaseError || value instanceof AuditForbiddenError;

export const auditErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? auditDatabaseError("authorize", cause)
    : auditForbiddenError("action_not_allowed");
