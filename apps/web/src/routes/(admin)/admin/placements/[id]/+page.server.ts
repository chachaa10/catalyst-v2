import {
  endPlacement,
  endPlacementSchema,
  getPlacement,
  listAdvisers,
  reassignPlacementAdviser,
  reassignPlacementAdviserSchema,
} from "@catalyst-v2/core/placements";
import type { AdviserOption } from "@catalyst-v2/core/placements";
import { redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import { failWith, formRecord, readOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const [placementResult, advisersResult] = await Promise.all([
    runServerEffect(getPlacement({ actor, placementId: params.id })),
    runServerEffect(listAdvisers({ actor })),
  ]);

  const adviserOptions = advisersResult.ok
    ? advisersResult.value.map((adviser: AdviserOption) => ({
        label: adviser.name,
        value: adviser.id,
      }))
    : [];

  return {
    adviserOptions,
    advisers: readOf(advisersResult),
    placement: readOf(placementResult),
    today: new Date().toISOString().slice(0, 10),
  };
}) satisfies PageServerLoad;

export const actions = {
  end: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(endPlacementSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      endPlacement({
        actor,
        effectiveDate: decoded.value.effectiveDate,
        placementId: decoded.value.placementId,
        reason: decoded.value.reason,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Placement ended.");

    return redirect(307, `/admin/placements/${decoded.value.placementId}`);
  },
  reassign: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(reassignPlacementAdviserSchema)(
        formRecord(formData)
      )
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      reassignPlacementAdviser({
        actor,
        adviserId: decoded.value.adviserId,
        placementId: decoded.value.placementId,
        reason: decoded.value.reason,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Adviser reassigned.");

    return redirect(307, `/admin/placements/${decoded.value.placementId}`);
  },
} satisfies Actions;
