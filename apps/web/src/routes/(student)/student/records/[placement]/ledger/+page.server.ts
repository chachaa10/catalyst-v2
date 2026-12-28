import { error, fail } from "@sveltejs/kit";

import { requireStudent } from "#lib/server/student/session.server.ts";
import {
  readLedgerPage,
  saveLedgerFromForm,
} from "#lib/server/student/work/ledger.server.ts";

import type { Actions, PageServerLoad } from "./$types";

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
    retryHref: `/student/records/${encodeURIComponent(placementSlug)}/ledger`,
  };
}) satisfies PageServerLoad;

export const actions = {
  save: async ({ locals, params, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();

    const outcome = await saveLedgerFromForm({
      actor,
      formData,
      placementId: params.placement,
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return { saved: outcome.value };
  },
} satisfies Actions;
