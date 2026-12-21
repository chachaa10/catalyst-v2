import { listPlacements } from "@catalyst-v2/core/placements";
import type { PlacementRow } from "@catalyst-v2/core/placements";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import {
  pageOf,
  pageSlice,
  paramOf,
  readOf,
  sizeOf,
} from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

const placementStatuses = ["active", "completed", "ended"] as const;

const dayMs = 86_400_000;

const rowsOf = (value: PlacementRow[], ending: number, now: Date) => {
  if (ending <= 0) {
    return value;
  }

  const soonest = now.getTime();

  const latest = soonest + ending * dayMs;

  return value.filter((row) => {
    const end = new Date(row.endsAt).getTime();

    return row.status === "active" && end >= soonest && end <= latest;
  });
};

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const search = paramOf(url, "search");

  const statusParameter = paramOf(url, "status");

  const statusValue = placementStatuses.find(
    (value) => value === statusParameter
  );

  const status = statusValue ?? "";

  const endingRaw = url.searchParams.get("ending");

  const endingParsed = Math.trunc(Number((endingRaw ?? "").trim()));

  const ending =
    endingRaw !== null && Number.isFinite(endingParsed) && endingParsed > 0
      ? endingParsed
      : 0;

  const input: Parameters<typeof listPlacements>[0] = { actor, search };

  if (statusValue !== undefined) {
    input.status = statusValue;
  } else if (ending > 0) {
    input.status = "active";
  }

  const result = await runServerEffect(listPlacements(input));

  const rows = result.ok ? rowsOf(result.value, ending, new Date()) : [];

  const read: ReadResult<typeof rows> = result.ok
    ? { ok: true, value: rows }
    : readOf(result);

  const sliced = pageSlice(
    rows,
    pageOf(url.searchParams.get("page")),
    sizeOf(url.searchParams.get("size"))
  );

  return {
    ending,
    page: sliced,
    placements: read,
    search,
    status,
  };
}) satisfies PageServerLoad;
