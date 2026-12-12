import { auditTargetTypes, listAudit } from "@catalyst-v2/core/audit";
import type { AuditFilter, AuditRow } from "@catalyst-v2/core/audit";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import {
  pageOf,
  paramOf,
  readOf,
  sizeOf,
} from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

interface AuditFact {
  action: string;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  createdAt: string;
  id: string;
  outcome: string;
  reason: string | null;
  targetId: string | null;
  targetType: string;
}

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

  const action = paramOf(url, "action");

  const actorId = paramOf(url, "actorId");

  const from = paramOf(url, "from");

  const outcome = paramOf(url, "outcome");

  const targetId = paramOf(url, "targetId");

  const targetType = paramOf(url, "targetType");

  const to = paramOf(url, "to");

  const filter: AuditFilter = {};

  if (action) {
    filter.action = action;
  }

  if (actorId) {
    filter.actorId = actorId;
  }

  if (from) {
    filter.from = from;
  }

  if (outcome) {
    filter.outcome = outcome;
  }

  if (targetId) {
    filter.targetId = targetId;
  }

  if (targetType) {
    filter.targetType = targetType;
  }

  if (to) {
    filter.to = to;
  }

  const limit = sizeOf(url.searchParams.get("size"));

  const page = pageOf(url.searchParams.get("page"));

  const result = await runServerEffect(
    listAudit({ actor, filter, limit, page })
  );

  const read: ReadResult<AuditFact[]> = result.ok
    ? { ok: true, value: result.value.rows.map(factOf) }
    : readOf(result);

  const total = result.ok ? result.value.total : 0;

  const pageCount = Math.max(1, Math.ceil(total / limit));

  return {
    action,
    actorId,
    audit: read,
    from,
    limit,
    outcome,
    page,
    pageCount,
    targetId,
    targetType,
    targetTypes: [...auditTargetTypes],
    to,
    total,
  };
}) satisfies PageServerLoad;
