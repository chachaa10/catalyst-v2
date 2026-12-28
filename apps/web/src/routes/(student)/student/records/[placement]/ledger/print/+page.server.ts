import { error } from "@sveltejs/kit";

import { readLedgerPage } from "#lib/server/student/work/ledger.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();
  const placementSlug = params.placement;
  const result = await readLedgerPage({ actor, placementId: placementSlug });

  if (result.kind === "not_found") {
    error(404, "Placement record not found.");
  }

  return {
    placementSlug,
    result,
    retryHref: `/student/records/${encodeURIComponent(placementSlug)}/ledger/print`,
  };
}) satisfies PageServerLoad;
