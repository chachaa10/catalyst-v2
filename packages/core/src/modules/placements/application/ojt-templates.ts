import { signedLinkSeconds } from "@core/modules/documents/documents.public";
import { readWorkCreditSummary } from "@core/modules/ojt-records/ojt-records.public";
import type { OjtTemplateKind } from "@core/modules/placements/domain/ojt-template";
import {
  normalizedTemplateVariant,
  ojtTemplateLabel,
  requiresHoursTarget,
  templateInstructionsProblemReason,
  templateVariantAllowed,
} from "@core/modules/placements/domain/ojt-template";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizePlacement as authorize } from "./placement-authorize";
import {
  placementConflictError,
  placementForbiddenError,
  placementNotFoundError,
  placementValidationError,
} from "./placement-errors";
import { commitPlacementWrite } from "./placement-writes";
import { OjtTemplateRepository } from "./ports/ojt-template-repository";
import { PlacementReadsRepository } from "./ports/placement-reads-repository";

const sectionCourseIdsFor = Effect.fn("placements.sectionCourseIdsFor")(
  function* sectionCourseIdsFor(actor: Actor) {
    if (actor.role !== "student" && actor.role !== "adviser") {
      return yield* placementForbiddenError("templates_role_account");
    }

    const repository = yield* OjtTemplateRepository;

    const ids = yield* repository.scopedSectionCourseIds({
      role: actor.role,
      userId: actor.userId,
    });

    if (actor.role === "student") {
      return ids;
    }

    if (ids.length === 0) {
      return yield* placementNotFoundError("no_section_course");
    }

    return ids;
  }
);

export const listOjtTemplates = Effect.fn("placements.listOjtTemplates")(
  function* listOjtTemplates(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "document",
      targetType: "document",
    });
    const sectionCourseIds = yield* sectionCourseIdsFor(input.actor);
    const repository = yield* OjtTemplateRepository;
    const rows = yield* repository.listCurrentTemplates({ sectionCourseIds });

    return rows.map((row) => ({
      ...row,
      label: ojtTemplateLabel(row.kind, row.variant),
      variant: normalizedTemplateVariant(row.kind, row.variant),
    }));
  }
);

export const openOjtTemplate = Effect.fn("placements.openOjtTemplate")(
  function* openOjtTemplate(input: {
    actor: Actor;
    kind: OjtTemplateKind;
    variant?: string | null | undefined;
  }) {
    yield* authorize({
      action: "download",
      actor: input.actor,
      resource: "document",
      targetType: "document",
    });
    const sectionCourseIds = yield* sectionCourseIdsFor(input.actor);
    const repository = yield* OjtTemplateRepository;

    if (!templateVariantAllowed(input.kind, input.variant)) {
      return yield* placementValidationError("template_kind_unknown", {
        field: "variant",
      });
    }

    const variant = normalizedTemplateVariant(input.kind, input.variant);

    const template = yield* repository.findCurrentTemplate({
      kind: input.kind,
      sectionCourseIds,
      variant,
    });

    if (!template) {
      return yield* placementNotFoundError("template");
    }

    if (template.scanStatus !== "ready") {
      return yield* placementConflictError("template_file_not_ready");
    }

    if (input.actor.role === "student" && requiresHoursTarget(input.kind)) {
      const placements = yield* PlacementReadsRepository;

      const placement = yield* placements.readStudentPlacement({
        userId: input.actor.userId,
      });

      if (!placement) {
        return yield* placementConflictError("pef_unavailable");
      }

      const credit = yield* readWorkCreditSummary({
        actor: input.actor,
        placementId: placement.id,
      });

      if (!credit.pefUnlocked) {
        const gateReason =
          credit.pefThresholdMinutes === null || credit.pefThresholdMinutes <= 0
            ? "hours_target_missing"
            : "hours_short";

        return yield* placementConflictError("pef_hours_gate", {
          gate: gateReason,
          recordedMinutes: credit.officialMinutes,
        });
      }
    }

    const resolvedVariant = normalizedTemplateVariant(
      template.kind,
      template.variant ?? variant
    );

    return {
      declaredType: template.declaredType,
      documentId: template.documentId,
      expiresIn: signedLinkSeconds,
      fileName: template.document.fileName,
      instructions: template.instructions,
      kind: template.kind,
      label: ojtTemplateLabel(template.kind, resolvedVariant),
      publishedAt: template.publishedAt,
      sizeBytes: template.document.sizeBytes,
      storageKey: template.storageKey,
      variant: resolvedVariant,
      version: template.version,
    };
  }
);

export const publishOjtTemplate = Effect.fn("placements.publishOjtTemplate")(
  function* publishOjtTemplate(input: {
    actor: Actor;
    documentId: string;
    instructions: string;
    kind: OjtTemplateKind;
    sectionCourseId: string;
    variant?: string | null | undefined;
  }) {
    yield* authorize({
      action: "upload",
      actor: input.actor,
      resource: "document",
      targetId: input.sectionCourseId,
      targetType: "section_course",
    });

    if (input.actor.role !== "adviser") {
      return yield* placementForbiddenError("publish_adviser_only");
    }

    const problem = templateInstructionsProblemReason(input.instructions);

    if (problem !== null) {
      return yield* placementValidationError(problem, {
        field: "instructions",
      });
    }

    if (input.documentId.trim().length === 0) {
      return yield* placementValidationError("template_file_required", {
        field: "file",
      });
    }

    if (!templateVariantAllowed(input.kind, input.variant)) {
      return yield* placementValidationError("template_kind_unknown", {
        field: "variant",
      });
    }

    const variant = normalizedTemplateVariant(input.kind, input.variant);
    const repository = yield* OjtTemplateRepository;

    const row = yield* commitPlacementWrite(
      "publish_template",
      repository.publishTemplate({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        documentId: input.documentId.trim(),
        instructions: input.instructions.trim(),
        kind: input.kind,
        sectionCourseId: input.sectionCourseId,
        variant,
      })
    );

    return {
      ...row,
      label: ojtTemplateLabel(row.kind, row.variant ?? variant),
      variant: normalizedTemplateVariant(row.kind, row.variant ?? variant),
    };
  }
);
