import { listCompanies } from "@catalyst-v2/core/organizations";

import {
  pageOf,
  pageSlice,
  paramOf,
  readOf,
  sizeOf,
} from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

const companyStatuses = ["pending", "approved", "rejected"] as const;

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const search = paramOf(url, "search");
  const statusParameter = paramOf(url, "status");

  const statusValue = companyStatuses.find(
    (value) => value === statusParameter
  );

  const status = statusValue ?? "";

  const input: Parameters<typeof listCompanies>[0] = { actor, search };

  if (statusValue !== undefined) {
    input.status = statusValue;
  }

  const pageNumber = pageOf(url.searchParams.get("page"));
  const pageSize = sizeOf(url.searchParams.get("size"));

  const deferred = (async () => {
    const result = await runServerEffect(listCompanies(input));

    const rows = result.ok ? result.value : [];

    const sliced = pageSlice(rows, pageNumber, pageSize);

    return { companies: readOf(result), page: sliced };
  })();

  return {
    search,
    status,
    deferred,
  };
}) satisfies PageServerLoad;
