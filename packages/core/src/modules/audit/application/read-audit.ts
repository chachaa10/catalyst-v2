import type { AuditFilter } from "@core/modules/audit/domain/audit";
import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { auditErrorFromIdentity } from "./audit-errors";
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
    const repository = yield* AuditRepository;

    return yield* repository.list({
      ...input.filter,
      limit: Math.min(Math.max(input.limit ?? 20, 1), 100),
      page: Math.max(input.page ?? 1, 1),
    });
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
    const repository = yield* AuditRepository;

    return yield* repository.forTarget({
      targetId: input.targetId,
      targetType: input.targetType,
    });
  }
);

export const archiveOldAuditRows = Effect.fn("audit.archiveOldAuditRows")(
  function* archiveOldAuditRows(input: { cutoff: Date }) {
    const repository = yield* AuditRepository;

    return yield* repository.archiveBefore(input.cutoff);
  }
);
