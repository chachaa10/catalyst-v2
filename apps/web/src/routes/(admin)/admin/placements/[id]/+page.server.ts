import {
  endPlacement,
  endPlacementSchema,
  getPlacement,
  listAdvisers,
  reassignPlacementAdviser,
  reassignPlacementAdviserSchema,
} from "@catalyst-v2/core/placements";
import type {
  AdviserOption,
  PlacementDetail,
} from "@catalyst-v2/core/placements";
import { fail, redirect } from "@sveltejs/kit";
import { Effect, Schema } from "effect";

import { formatDate } from "#lib/admin/format.ts";
import { failWith, formRecord, readOf } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { decide, field } from "#lib/server/flash.server.ts";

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
      Schema.decodeUnknownEffect(endPlacementSchema, { errors: "all" })(
        formRecord(formData)
      )
    );

    if (!decoded.ok) {
      return fail(400, { error: appErrorMessage(decoded.error) });
    }

    const outcome = await runServerEffect(
      decide({
        before: Effect.option(
          getPlacement({ actor, placementId: decoded.value.placementId })
        ),
        changes: (before: PlacementDetail, after: string) => [
          field("End date", formatDate(before.endsAt), formatDate(after)),
        ],
        cookies,
        noChangesText: (after) =>
          `Placement ended on ${after}. It no longer counts as an active placement.`,
        text: (after) =>
          `Placement ended on ${after}. It no longer counts as an active placement.`,
        title: "Placement ended",
        write: Effect.map(
          endPlacement({
            actor,
            effectiveDate: decoded.value.effectiveDate,
            placementId: decoded.value.placementId,
            reason: decoded.value.reason,
          }),
          () => decoded.value.effectiveDate
        ),
      })
    );

    if (!outcome.ok) {
      return failWith(outcome.error);
    }

    return redirect(307, `/admin/placements/${decoded.value.placementId}`);
  },
  reassign: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(reassignPlacementAdviserSchema, {
        errors: "all",
      })(formRecord(formData))
    );

    if (!decoded.ok) {
      return fail(400, { error: appErrorMessage(decoded.error) });
    }

    const advisers = await runServerEffect(listAdvisers({ actor }));

    const nextAdviser = advisers.ok
      ? advisers.value.find((adviser) => adviser.id === decoded.value.adviserId)
      : undefined;

    const outcome = await runServerEffect(
      decide({
        before: Effect.option(
          getPlacement({ actor, placementId: decoded.value.placementId })
        ),
        changes: (before: PlacementDetail, after: string | null) =>
          after === null ? [] : [field("Adviser", before.adviserName, after)],
        cookies,
        noChangesText: () =>
          "Adviser reassigned for this placement. The new adviser now owns it.",
        text: () =>
          "Adviser reassigned for this placement. The new adviser now owns it.",
        title: "Adviser reassigned",
        write: Effect.map(
          reassignPlacementAdviser({
            actor,
            adviserId: decoded.value.adviserId,
            placementId: decoded.value.placementId,
            reason: decoded.value.reason,
          }),
          () => nextAdviser?.name ?? null
        ),
      })
    );

    if (!outcome.ok) {
      return failWith(outcome.error);
    }

    return redirect(307, `/admin/placements/${decoded.value.placementId}`);
  },
} satisfies Actions;
