import type { AuditFilter } from "@catalyst-v2/core/audit";

import { paramOf } from "#lib/server/admin-load.server.ts";

export const auditFilters = (url: URL) => {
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

  return { filter, action, actorId, from, outcome, targetId, targetType, to };
};
