import {
  adminAuditFilterDenied,
  adminAuditRow,
  adminAuditVisibility,
  isAdminAuditRowVisible,
} from "@core/modules/audit/domain/admin-audit";
import { auditReasonMaxLength } from "@core/modules/audit/domain/audit";
import type { AuditFilter } from "@core/modules/audit/domain/audit";
import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { Effect, Schema, Result } from "effect";

import { auditErrorFromIdentity, auditForbiddenError } from "./audit-errors";
import { AuditRepository } from "./ports/audit-repository";

const reasonOf = Schema.decodeUnknownResult(
  Schema.Trim.pipe(
    Schema.check(
      Schema.isMinLength(1),
      Schema.isMaxLength(auditReasonMaxLength)
    )
  )
);

const cell = (value: string | null) => {
  if (value === null) {
    return '""';
  }

  const text = value;
  const safe = /^\s*[=+@-]/u.test(text) ? `'${text}` : text;

  return `"${safe.replaceAll('"', '""')}"`;
};

export const exportAudit = Effect.fn("audit.exportAudit")(
  function* exportAudit(input: {
    actor: Actor;
    filter: AuditFilter;
    reason: string;
  }) {
    yield* authorize({
      actor: input.actor,
      action: "export",
      resource: "audit",
      targetType: "audit",
      targetId: null,
    }).pipe(Effect.mapError(auditErrorFromIdentity));
    yield* authorize({
      actor: input.actor,
      action: "read",
      resource: "audit",
      targetType: input.filter.targetType ?? "audit",
      targetId: input.filter.targetId ?? null,
    }).pipe(Effect.mapError(auditErrorFromIdentity));
    const admin = input.actor.role === "admin";

    if (admin && adminAuditFilterDenied(input.filter)) {
      return yield* auditForbiddenError("action_not_allowed");
    }

    const reason = reasonOf(input.reason);

    if (Result.isFailure(reason)) {
      return yield* auditForbiddenError("export_reason_required");
    }

    const repo = yield* AuditRepository;

    const query = {
      ...input.filter,
      page: 1,
      limit: 100,
      allRows: true,
    };

    const { rows: listed } = admin
      ? yield* repo.list({ ...query, adminVisibility: adminAuditVisibility })
      : yield* repo.list(query);

    const rows = admin
      ? listed
          .filter((row) => isAdminAuditRowVisible(row))
          .map((row) => adminAuditRow(row))
      : listed;

    const lines = rows.map((row) =>
      [
        row.id,
        row.createdAt.toISOString(),
        row.actorId,
        row.actorRole,
        row.action,
        row.targetType,
        row.targetId,
        row.outcome,
      ]
        .map(cell)
        .join(",")
    );

    yield* repo.append({
      action: "audit.export",
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      targetType: "audit",
      targetId: null,
      reason: reason.success,
      outcome: "done",
      metadata: { rows: rows.length, filters: { ...input.filter } },
    });

    return [
      "Event ID,Time (UTC),Actor ID,Actor role,Action,Target type,Target ID,Outcome",
      ...lines,
      "",
    ].join("\r\n");
  }
);
