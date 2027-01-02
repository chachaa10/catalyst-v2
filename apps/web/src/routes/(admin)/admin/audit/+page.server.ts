import { adminAuditTargetTypes, listAudit } from "@catalyst-v2/core/audit";
import type { AuditRow } from "@catalyst-v2/core/audit";

import type { AuditRecord as AuditFact } from "#lib/features/admin/audit-presentation.ts";
import type { ReadResult } from "#lib/server/admin-load.server.ts";
import { pageOf, readOf, sizeOf } from "#lib/server/admin-load.server.ts";
import { auditFilters } from "#lib/server/audit-filters.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

const factOf = (row: AuditRow) => {
  const fact: AuditFact = {
    action: row.action,
    actorId: row.actorId,
    actorName: row.actorName,
    actorRole: row.actorRole,
    createdAt: row.createdAt.toISOString(),
    id: row.id,
    outcome: row.outcome,
    reason: row.reason,
    targetId: row.targetId,
    targetType: row.targetType,
  };

  return fact;
};

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const { filter, action, actorId, from, outcome, targetId, targetType, to } =
    auditFilters(url);

  const limit = sizeOf(url.searchParams.get("size"));

  const page = pageOf(url.searchParams.get("page"));

  const deferred = (async () => {
    const result = await runServerEffect(
      listAudit({ actor, filter, limit, page })
    );

    const read: ReadResult<AuditFact[]> = result.ok
      ? { ok: true, value: result.value.rows.map(factOf) }
      : readOf(result);

    const total = result.ok ? result.value.total : 0;

    const pageCount = Math.max(1, Math.ceil(total / limit));

    return { audit: read, pageCount, total };
  })();

  return {
    action,
    actorId,
    from,
    limit,
    outcome,
    page,
    targetId,
    targetType,
    targetTypes: [...adminAuditTargetTypes],
    to,
    deferred,
  };
}) satisfies PageServerLoad;
