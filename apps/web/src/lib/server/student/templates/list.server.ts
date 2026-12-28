import type { Actor } from "@catalyst-v2/core/identity";
import {
  listOjtTemplates,
  ojtTemplateKinds,
  readStudentPlacementDetail,
} from "@catalyst-v2/core/placements";

import {
  formatStudentMinutes,
  studentStatusLabel,
} from "#lib/features/student/format.ts";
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

const variantOf = (row: { readonly variant?: string | null }) =>
  row.variant ?? null;

const variantLabel = (variant: string) => {
  if (variant === "general") {
    return "General";
  }

  if (variant === "named") {
    return "Named";
  }

  return studentStatusLabel(variant);
};

const templateLabel = (label: string, variant: string | null) => {
  if (variant === null) {
    return label;
  }

  const suffix = variantLabel(variant);

  return label.toLowerCase().includes(suffix.toLowerCase())
    ? label
    : `${label} (${suffix})`;
};

const templateHref = (kind: string, variant: string | null) =>
  variant === null
    ? `/student/templates/file/${kind}`
    : `/student/templates/file/${kind}?variant=${encodeURIComponent(variant)}`;

const pefLockedReason = (placement: TemplatesListView["placement"]) => {
  if (placement === null) {
    return "The evaluation form opens when your official credit reaches the evaluation threshold.";
  }

  if (placement.pefThresholdMinutes === null) {
    return `The evaluation form opens after your school confirms the evaluation threshold. Official credited hours are ${formatStudentMinutes(placement.officialMinutes)}.`;
  }

  return `The evaluation form opens when your official credit reaches the evaluation threshold. Official credited hours are ${formatStudentMinutes(placement.officialMinutes)} of ${formatStudentMinutes(placement.pefThresholdMinutes)}.`;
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
          pefThresholdMinutes: placementView.hours.pefThresholdMinutes,
        };

  const gateOpen = placementView?.hours.pefUnlocked ?? false;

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
      const variant = variantOf(row);

      return {
        fileName: row.document.fileName,
        href: templateHref(row.kind, variant),
        instructions: row.instructions,
        kind: row.kind,
        label: templateLabel(row.label, variant),
        locked,
        lockedReason: locked ? pefLockedReason(placement) : null,
        publishedAt: row.publishedAt,
        sizeBytes: row.document.sizeBytes,
        variant,
        version: row.version,
      } satisfies TemplateItemView;
    })
    .toSorted((left, right) => {
      const kindDiff =
        (kindOrder.get(left.kind) ?? 0) - (kindOrder.get(right.kind) ?? 0);

      if (kindDiff !== 0) {
        return kindDiff;
      }

      return (left.variant ?? "").localeCompare(right.variant ?? "");
    });

  return {
    kind: "ready",
    value: { placement, templates },
  } satisfies TemplatesLoadResult;
};
