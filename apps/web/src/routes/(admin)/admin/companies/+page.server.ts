import { listCompaniesPage } from "@catalyst-v2/core/organizations";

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

  const pageNumber = pageOf(url.searchParams.get("page"));
  const pageSize = sizeOf(url.searchParams.get("size"));

  const input: Parameters<typeof listCompaniesPage>[0] = {
    actor,
    page: pageNumber,
    search,
    size: pageSize,
  };

  if (statusValue !== undefined) {
    input.status = statusValue;
  }

  const deferred = (async () => {
    const result = await runServerEffect(listCompaniesPage(input));

    if (result.ok) {
      return {
        companies: { ok: true as const, value: result.value.rows },
        page: result.value,
      };
    }

    const failure = readOf(result);

    return {
      companies: {
        message: failure.ok ? "Companies did not load" : failure.message,
        ok: false as const,
      },
      page: pageSlice([], pageNumber, pageSize),
    };
  })();

  return {
    search,
    status,
    deferred,
  };
}) satisfies PageServerLoad;
