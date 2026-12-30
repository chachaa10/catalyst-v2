import {
  adminAuditFilterDenied,
  adminAuditRow,
  adminAuditVisibility,
  isAdminAuditRowVisible,
} from "@core/modules/audit/domain/admin-audit";
import type { AuditFilter } from "@core/modules/audit/domain/audit";
import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { auditErrorFromIdentity, auditForbiddenError } from "./audit-errors";
import { AuditRepository } from "./ports/audit-repository";

const guarded = (input: {
  actor: Actor;
  targetId: string;
  targetType: string;
}) =>
  authorize({
    action: "read",
    actor: input.actor,
    resource: "audit",
    targetId: input.targetId,
    targetType: input.targetType,
  }).pipe(Effect.mapError(auditErrorFromIdentity));

export const listAudit = Effect.fn("audit.listAudit")(
  function* listAudit(input: {
    actor: Actor;
    filter: AuditFilter;
    limit?: number;
    page?: number;
  }) {
    yield* guarded({
      actor: input.actor,
      targetId: input.filter.targetId ?? "",
      targetType: input.filter.targetType ?? "audit",
    });
    const admin = input.actor.role === "admin";

    if (admin && adminAuditFilterDenied(input.filter)) {
      return yield* auditForbiddenError("action_not_allowed");
    }

    const repository = yield* AuditRepository;

    const bounds = {
      limit: Math.min(Math.max(input.limit ?? 20, 1), 100),
      page: Math.max(input.page ?? 1, 1),
    };

    const page = admin
      ? yield* repository.list({
          ...input.filter,
          ...bounds,
          adminVisibility: adminAuditVisibility,
        })
      : yield* repository.list({ ...input.filter, ...bounds });

    if (!admin) {
      return page;
    }

    const rows = page.rows
      .filter((row) => isAdminAuditRowVisible(row))
      .map((row) => adminAuditRow(row));

    return {
      rows,
      total: Math.max(0, page.total - (page.rows.length - rows.length)),
    };
  }
);

export const auditForTarget = Effect.fn("audit.auditForTarget")(
  function* auditForTarget(input: {
    actor: Actor;
    targetId: string;
    targetType: string;
  }) {
    yield* guarded({
      actor: input.actor,
      targetId: input.targetId,
      targetType: input.targetType,
    });
    const admin = input.actor.role === "admin";

    if (admin && adminAuditFilterDenied({ targetType: input.targetType })) {
      return yield* auditForbiddenError("action_not_allowed");
    }

    const repository = yield* AuditRepository;

    const rows = yield* repository.forTarget({
      targetId: input.targetId,
      targetType: input.targetType,
    });

    if (!admin) {
      return rows;
    }

    return rows
      .filter((row) => isAdminAuditRowVisible(row))
      .map((row) => adminAuditRow(row));
  }
);
