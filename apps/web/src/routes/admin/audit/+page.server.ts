import {
  auditOutcomes,
  auditTargetTypes,
  listAudit,
} from "@catalyst-v2/core/audit";
import type { AuditRow } from "@catalyst-v2/core/audit";
import { error } from "@sveltejs/kit";

import { loadAdminActor } from "../../../lib/server/admin-actor";
import {
  appErrorMessage,
  appErrorStatus,
} from "../../../lib/server/admin.server";
import { runServerEffect } from "../../../lib/server/effect-result.server";
import type { PageServerLoad } from "./$types";

const pageSizes = new Set([20, 50, 100]);
const defaultPageSize = 20;

/** One read: a value, or the message that stands in place of the value. */
type ReadResult<T> =
  | { ok: true; value: T }
  | { failure: { message: string }; ok: false };

const value = (raw: string | null) => (raw ?? "").trim();

const oneOf = (raw: string | null, allowed: readonly string[]) => {
  const text = value(raw);
  return (allowed as readonly string[]).includes(text) ? text : "";
};

const pageOf = (raw: string | null) => {
  const page = Math.trunc(Number(value(raw)));
  return Number.isFinite(page) && page > 0 ? page : 1;
};

const sizeOf = (raw: string | null) => {
  const size = Math.trunc(Number(value(raw)));
  return pageSizes.has(size) ? size : defaultPageSize;
};

/**
 * A failed read shows a named failure instead of an empty list.
 * A denied read keeps its own status page.
 */
const failureOf = (cause: unknown): { message: string } => {
  const message = appErrorMessage(cause);
  const status = appErrorStatus(cause);
  if (status < 500) {
    error(status, message);
  }
  return { message };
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
  const pageSize = sizeOf(url.searchParams.get("size"));
  const requestedPage = pageOf(url.searchParams.get("page"));

  const first = await runServerEffect(
    listAudit({ actor, filter, limit: pageSize, page: requestedPage })
  );
  if (!first.ok) {
    return {
      filter,
      outcomes: [...auditOutcomes],
      page: 1,
      pageSize,
      rows: { failure: failureOf(first.error), ok: false as const },
      targetTypes: [...auditTargetTypes],
      total: 0,
    };
  }

  // A page past the end reads the last page, so the count and the rows agree.
  const { total } = first.value;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, pageCount);

  const read =
    page === requestedPage
      ? first
      : await runServerEffect(
          listAudit({ actor, filter, limit: pageSize, page })
        );

  const rows: ReadResult<AuditRow[]> = read.ok
    ? { ok: true, value: read.value.rows }
    : { failure: failureOf(read.error), ok: false };

  return {
    filter,
    outcomes: [...auditOutcomes],
    page,
    pageSize,
    rows,
    targetTypes: [...auditTargetTypes],
    total,
  };
}) satisfies PageServerLoad;
