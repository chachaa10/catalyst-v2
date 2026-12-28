import type { Actor } from "@catalyst-v2/core/identity";
import {
  listPlacementHolds,
  readPlacementWorkSummary,
} from "@catalyst-v2/core/ojt-records";

import type {
  HoldsPageRead,
  PlacementHoldView,
} from "#lib/features/student/work/holds/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

const sourceLabel = (source: "school" | "company") =>
  source === "company" ? "Company restriction" : "School restriction";

export const readHoldsPage = async (input: {
  actor: Actor;
  placementId: string;
}) => {
  const [holdsResult, summaryResult] = await Promise.all([
    runServerEffect(
      listPlacementHolds({
        actor: input.actor,
        placementId: input.placementId,
      })
    ),
    runServerEffect(
      readPlacementWorkSummary({
        actor: input.actor,
        placementId: input.placementId,
      })
    ),
  ]);

  if (!holdsResult.ok) {
    const failure = diagnose(holdsResult.error);

    if (failure.code === "NOT_FOUND") {
      return { kind: "not_found" } satisfies HoldsPageRead;
    }

    return {
      kind: "error",
      message: failure.message,
    } satisfies HoldsPageRead;
  }

  if (!summaryResult.ok) {
    const failure = diagnose(summaryResult.error);

    if (failure.code === "NOT_FOUND") {
      return { kind: "not_found" } satisfies HoldsPageRead;
    }

    return {
      kind: "error",
      message: failure.message,
    } satisfies HoldsPageRead;
  }

  const holds: PlacementHoldView[] = holdsResult.value.map((hold, index) => {
    const active = hold.status === "active";

    return {
      active,
      createdByName: hold.createdByName,
      createdAt: hold.createdAt,
      endsOn: hold.endsOn,
      key: `${hold.startsOn}|${hold.createdAt}|${index}`,
      reason: hold.reason,
      releaseReason: hold.releaseReason,
      releasedAt: hold.releasedAt,
      sourceKey: hold.source,
      sourceLabel: sourceLabel(hold.source),
      startsOn: hold.startsOn,
      statusKey: active ? "active" : "released",
      statusLabel: active ? "Active" : "Released",
    } satisfies PlacementHoldView;
  });

  const summary = summaryResult.value;

  return {
    kind: "ready",
    value: {
      activeCount: holds.filter((hold) => hold.active).length,
      blockedReason: summary.blockedReason,
      canRecord: summary.canRecord,
      companyName: summary.placement.companyName,
      holds,
      positionTitle: summary.placement.positionTitle,
    },
  } satisfies HoldsPageRead;
};
