import type {
  AuditMetadata,
  AuditMetadataValue,
} from "@core/modules/audit/domain/audit";
import { Schema } from "effect";

const isAuditMetadataValue = (value: unknown): value is AuditMetadataValue => {
  if (
    value === null ||
    value === undefined ||
    Schema.is(Schema.String)(value) ||
    Schema.is(Schema.Finite)(value) ||
    Schema.is(Schema.Boolean)(value)
  ) {
    return true;
  }

  if (Array.isArray(value)) {
    return value.every(isAuditMetadataValue);
  }

  return (
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every(isAuditMetadataValue)
  );
};

export const isAuditMetadata = (value: unknown): value is AuditMetadata =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every(isAuditMetadataValue);

export const auditMetadataSchema =
  Schema.declare<AuditMetadata>(isAuditMetadata);

export const auditLogRowSchema = Schema.Struct({
  action: Schema.String,
  actorId: Schema.NullOr(Schema.BigInt),
  actorRole: Schema.NullOr(Schema.String),
  createdAt: Schema.Date,
  entityId: Schema.NullOr(Schema.BigInt),
  entitySlug: Schema.NullOr(Schema.String),
  entityType: Schema.String,
  id: Schema.BigInt,
  newValues: Schema.NullOr(auditMetadataSchema),
  reason: Schema.NullOr(Schema.String),
  requestId: Schema.NullOr(Schema.String),
});

export const auditIdRowSchema = Schema.Struct({ id: Schema.BigInt });
