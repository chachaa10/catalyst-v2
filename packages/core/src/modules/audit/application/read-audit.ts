import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { authorize } from "../../identity/application/authorize";
import type { AuditFilter } from "../domain/audit";
import { AuditRepository } from "./ports/audit-repository";

const guarded = (input: {
  action?: "read";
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
  });

/** One page of the trail. The admin filters by actor, action, target, and date. */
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

/** The trail for one record. A record page links here with the target filter. */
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

/** The retention job sets the archive time on the old rows. */
export const archiveOldAuditRows = Effect.fn("audit.archiveOldAuditRows")(
  function* archiveOldAuditRows(input: { cutoff: Date }) {
    const repository = yield* AuditRepository;
    return yield* repository.archiveBefore(input.cutoff);
  }
);
