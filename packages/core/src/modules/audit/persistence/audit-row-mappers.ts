import type { Prisma } from "@catalyst-v2/db/generated";
import type {
  AuditMetadata,
  AuditMetadataValue,
  AuditOutcome,
  AuditRow,
} from "@core/modules/audit/domain/audit";

import { isAuditMetadata } from "./audit-row-schemas";

export interface AuditRowSource {
  action: string;
  actorId: bigint | null;
  actorRole: string | null;
  createdAt: Date;
  entityId: bigint | null;
  entitySlug: string | null;
  entityType: string;
  id: bigint;
  newValues: AuditMetadata | Prisma.JsonValue | null;
  reason: string | null;
  requestId: string | null;
}

const outcomes: readonly AuditOutcome[] = ["done", "denied", "failed"];

const isAuditOutcome = (
  value: AuditRowSource["newValues"] | AuditMetadataValue | undefined
): value is AuditOutcome => outcomes.some((candidate) => candidate === value);

const storedOutcome = (value: AuditRowSource["newValues"]) => {
  if (!isAuditMetadata(value)) {
    return "done";
  }

  const { outcome } = value;

  if (!isAuditOutcome(outcome)) {
    return "done";
  }

  return outcome;
};

const storedMetadata = (value: AuditRowSource["newValues"]) => {
  if (!isAuditMetadata(value)) {
    return null;
  }

  const entries = Object.entries(value).filter(([key]) => key !== "outcome");

  return Object.fromEntries(entries);
};

export const toAuditRow = (
  row: AuditRowSource,
  actorName: string | null = null
) =>
  ({
    action: row.action,
    actorId: row.actorId === null ? null : String(row.actorId),
    actorName,
    actorRole: row.actorRole,
    archivedAt: null,
    createdAt: row.createdAt,
    id: String(row.id),
    metadata: storedMetadata(row.newValues),
    outcome: storedOutcome(row.newValues),
    reason: row.reason,
    requestId: row.requestId,
    targetId:
      row.entitySlug ?? (row.entityId === null ? null : String(row.entityId)),
    targetType: row.entityType,
  }) satisfies AuditRow;
