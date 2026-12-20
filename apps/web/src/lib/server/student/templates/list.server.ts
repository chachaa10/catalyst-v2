import type { Actor } from "@catalyst-v2/core/identity";
import {
  listOjtTemplates,
  ojtTemplateKinds,
  readStudentPlacementDetail,
} from "@catalyst-v2/core/placements";

import { formatStudentMinutes } from "#lib/features/student/format.ts";
import type {
  TemplateItemView,
  TemplatesListView,
  TemplatesLoadResult,
} from "#lib/features/student/templates/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

const kindOrder = new Map<string, number>(
  ojtTemplateKinds.map((kind, index) => [kind, index])
);

const pefLockedReason = (placement: TemplatesListView["placement"]) => {
  if (placement === null) {
    return "The evaluation form opens after your placement is cleared and approved hours reach the target.";
  }

  if (placement.targetMinutes === null) {
    return `The evaluation form opens after your school confirms the hours target. Official approved hours are ${formatStudentMinutes(placement.officialMinutes)}.`;
  }

  return `The evaluation form opens after approved hours reach the target. Official approved hours are ${formatStudentMinutes(placement.officialMinutes)} of ${formatStudentMinutes(placement.targetMinutes)}.`;
};

export const loadTemplatesList = async (actor: Actor) => {
  const [templatesResult, placementResult] = await Promise.all([
    runServerEffect(listOjtTemplates({ actor })),
    runServerEffect(readStudentPlacementDetail({ actor })),
  ]);

  const placementView = placementResult.ok ? placementResult.value : null;

  const placement =
    placementView === null
      ? null
      : {
          companyName: placementView.companyName,
          officialMinutes: placementView.hours.officialMinutes,
          targetMinutes: placementView.hours.targetMinutes,
        };

  const gateOpen =
    placement !== null &&
    placement.targetMinutes !== null &&
    placement.targetMinutes > 0 &&
    placement.officialMinutes >= placement.targetMinutes;

  if (!templatesResult.ok) {
    const failure = diagnose(templatesResult.error);

    if (failure.code === "NOT_FOUND") {
      return {
        kind: "ready",
        value: { placement, templates: [] },
      } satisfies TemplatesLoadResult;
    }

    return {
      kind: "error",
      message: failure.message,
    } satisfies TemplatesLoadResult;
  }

  const templates: TemplateItemView[] = templatesResult.value
    .map((row) => {
      const locked = row.kind === "performance_evaluation_form" && !gateOpen;

      return {
        fileName: row.document.fileName,
        href: `/student/templates/file/${row.kind}`,
        instructions: row.instructions,
        kind: row.kind,
        label: row.label,
        locked,
        lockedReason: locked ? pefLockedReason(placement) : null,
        publishedAt: row.publishedAt,
        sizeBytes: row.document.sizeBytes,
        version: row.version,
      };
    })
    .toSorted(
      (left, right) =>
        (kindOrder.get(left.kind) ?? 0) - (kindOrder.get(right.kind) ?? 0)
    );

  return {
    kind: "ready",
    value: { placement, templates },
  } satisfies TemplatesLoadResult;
};
