import { listCases } from "@catalyst-v2/core/verification";

import {
  pageOf,
  pageSlice,
  paramOf,
  readOf,
  sizeOf,
} from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

const verificationStatuses = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "closed_unapproved",
] as const;

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const search = paramOf(url, "search");
  const statusParameter = paramOf(url, "status");

  const statusValue = verificationStatuses.find(
    (value) => value === statusParameter
  );

  const status = statusValue ?? "";

  const input: Parameters<typeof listCases>[0] = { actor, search };

  if (statusValue !== undefined) {
    input.status = statusValue;
  }

  const result = await runServerEffect(listCases(input));

  const rows = result.ok ? result.value : [];

  const sliced = pageSlice(
    rows,
    pageOf(url.searchParams.get("page")),
    sizeOf(url.searchParams.get("size"))
  );

  return {
    cases: readOf(result),
    page: sliced,
    search,
    status,
  };
}) satisfies PageServerLoad;
