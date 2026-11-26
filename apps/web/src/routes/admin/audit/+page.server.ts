import {
  auditOutcomes,
  auditTargetTypes,
  listAudit,
} from "@catalyst-v2/core/audit";
import { error } from "@sveltejs/kit";

import { loadAdminActor } from "../../../lib/server/admin-actor";
import {
  appErrorMessage,
  appErrorStatus,
} from "../../../lib/server/admin.server";
import { runServerEffect } from "../../../lib/server/effect-result.server";
import type { PageServerLoad } from "./$types";

const pageSize = 20;

const value = (raw: string | null) => (raw ?? "").trim();

const oneOf = (raw: string | null, allowed: readonly string[]) => {
  const text = value(raw);
  return (allowed as readonly string[]).includes(text) ? text : "";
};

export const load = (async ({ request, url }) => {
  const { actor } = await loadAdminActor(request.headers);
  const filter = {
    action: value(url.searchParams.get("action")),
    actorId: value(url.searchParams.get("actorId")),
    from: value(url.searchParams.get("from")),
    outcome: oneOf(url.searchParams.get("outcome"), auditOutcomes),
    targetId: value(url.searchParams.get("targetId")),
    targetType: oneOf(url.searchParams.get("targetType"), auditTargetTypes),
    to: value(url.searchParams.get("to")),
  };
  const page = Math.max(1, Number(value(url.searchParams.get("page"))) || 1);
  const result = await runServerEffect(
    listAudit({ actor, filter, limit: pageSize, page })
  );
  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
  return {
    filter,
    outcomes: [...auditOutcomes],
    page,
    pageSize,
    rows: result.value.rows,
    targetTypes: [...auditTargetTypes],
    total: result.value.total,
  };
}) satisfies PageServerLoad;
