import { listMemberships } from "@catalyst-v2/core/organizations";

import {
  pageOf,
  pageSlice,
  paramOf,
  readOf,
  sizeOf,
} from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

const membershipStatuses = ["pending", "active", "revoked"] as const;

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const search = paramOf(url, "search");
  const statusParameter = paramOf(url, "status");

  const statusValue = membershipStatuses.find(
    (value) => value === statusParameter
  );

  const status = statusValue ?? "";

  const input: Parameters<typeof listMemberships>[0] = { actor, search };

  if (statusValue !== undefined) {
    input.status = statusValue;
  }

  const result = await runServerEffect(listMemberships(input));

  const rows = result.ok ? result.value : [];

  const sliced = pageSlice(
    rows,
    pageOf(url.searchParams.get("page")),
    sizeOf(url.searchParams.get("size"))
  );

  return {
    memberships: readOf(result),
    page: sliced,
    search,
    status,
  };
}) satisfies PageServerLoad;
