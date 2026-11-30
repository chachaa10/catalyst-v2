import { listCases } from "@catalyst-v2/core/verification";
import type {
  VerificationCaseRow,
  VerificationStatus,
} from "@catalyst-v2/core/verification";
import { error } from "@sveltejs/kit";

import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";

import type { PageServerLoad } from "./$types";

const statuses = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "closed_unapproved",
] as const;
const pageSizes = new Set([10, 20, 50]);
const defaultPageSize = 20;

/** One read: a value, or the message that stands in place of the value. */
type ReadResult<T> =
  | { ok: true; value: T }
  | { failure: { message: string }; ok: false };

const toStatus = (value: string): VerificationStatus | undefined =>
  statuses.find((status) => status === value);

const pageOf = (raw: string | null) => {
  const page = Math.trunc(Number((raw ?? "").trim()));
  return Number.isFinite(page) && page > 0 ? page : 1;
};

const sizeOf = (raw: string | null) => {
  const size = Math.trunc(Number((raw ?? "").trim()));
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

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();
  const status = toStatus(url.searchParams.get("status") ?? "");
  const pageSize = sizeOf(url.searchParams.get("size"));
  const requestedPage = pageOf(url.searchParams.get("page"));

  const listed = await runServerEffect(listCases({ actor, search, status }));

  const cases: ReadResult<VerificationCaseRow[]> = listed.ok
    ? { ok: true, value: listed.value }
    : { failure: failureOf(listed.error), ok: false };
  const total = cases.ok ? cases.value.length : 0;

  // A page past the end reads the last page, so the count and the rows agree.
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, pageCount);

  return { cases, page, pageSize, search, status: status ?? "", total };
}) satisfies PageServerLoad;
