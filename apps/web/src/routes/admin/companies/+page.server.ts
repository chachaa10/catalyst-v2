import { listCompanies } from "@catalyst-v2/core/organizations";
import type { CompanyRow } from "@catalyst-v2/core/organizations";
import { error } from "@sveltejs/kit";

import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";

import type { PageServerLoad } from "./$types";

const statuses = ["pending", "approved", "rejected", "suspended"] as const;
const pageSizes = new Set([10, 20, 50]);
const defaultPageSize = 20;

type ReadResult<T> =
  | { ok: true; value: T }
  | { failure: { message: string }; ok: false };

const toStatus = (value: string) => statuses.find((status) => status === value);

const pageOf = (raw: string | null) => {
  const page = Math.trunc(Number((raw ?? "").trim()));

  return Number.isFinite(page) && page > 0 ? page : 1;
};

const sizeOf = (raw: string | null) => {
  const size = Math.trunc(Number((raw ?? "").trim()));

  return pageSizes.has(size) ? size : defaultPageSize;
};

const failureOf = (cause: unknown) => {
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

  const listed = await runServerEffect(
    status === undefined
      ? listCompanies({ actor, search })
      : listCompanies({ actor, search, status })
  );

  const companies: ReadResult<CompanyRow[]> = listed.ok
    ? { ok: true, value: listed.value }
    : { failure: failureOf(listed.error), ok: false };

  const total = companies.ok ? companies.value.length : 0;

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, pageCount);

  return { companies, page, pageSize, search, status: status ?? "", total };
}) satisfies PageServerLoad;
