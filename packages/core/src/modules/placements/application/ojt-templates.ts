import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from "../../../shared/errors";
import { signedLinkSeconds } from "../../documents/documents.public";
import { authorize } from "../../identity/identity.public";
import { hoursGate, minutesLabel } from "../domain/lcc-workflow";
import type { OjtTemplateKind } from "../domain/ojt-template";
import {
  ojtTemplateLabels,
  requiresHoursTarget,
  templateInstructionsProblem,
} from "../domain/ojt-template";
import { OjtTemplateRepository } from "./ports/ojt-template-repository";
import { PlacementReadsRepository } from "./ports/placement-reads-repository";

const sectionCourseIdsFor = Effect.fn("placements.sectionCourseIdsFor")(
  function* sectionCourseIdsFor(actor: Actor) {
    if (actor.role !== "student" && actor.role !== "adviser") {
      return yield* forbiddenError(
        "The templates belong to a student or an adviser account."
      );
    }
    const repository = yield* OjtTemplateRepository;
    const ids = yield* repository.scopedSectionCourseIds({
      role: actor.role,
      userId: actor.userId,
    });
    if (ids.length === 0) {
      return yield* notFoundError("The account holds no section course.");
    }
    return ids;
  }
);

/**
 * The current templates of the own section courses.
 * A retired version stays out of the list, so an old file never leaks.
 */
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
      label: ojtTemplateLabels[row.kind],
    }));
  }
);

/**
 * Open one current template.
 * The PEF waits for the program target. The other templates open at any time.
 */
export const openOjtTemplate = Effect.fn("placements.openOjtTemplate")(
  function* openOjtTemplate(input: { actor: Actor; kind: OjtTemplateKind }) {
    yield* authorize({
      action: "download",
      actor: input.actor,
      resource: "document",
      targetType: "document",
    });
    const sectionCourseIds = yield* sectionCourseIdsFor(input.actor);
    const repository = yield* OjtTemplateRepository;
    const template = yield* repository.findCurrentTemplate({
      kind: input.kind,
      sectionCourseIds,
    });
    if (!template) {
      return yield* notFoundError("Template not found.");
    }
    if (template.scanStatus !== "ready") {
      return yield* conflictError("The template file is not ready.");
    }
    if (input.actor.role === "student" && requiresHoursTarget(input.kind)) {
      const placements = yield* PlacementReadsRepository;
      const placement = yield* placements.readStudentPlacement({
        userId: input.actor.userId,
      });
      if (!placement) {
        return yield* conflictError(
          "The PEF opens after the adviser clears a placement and records hours."
        );
      }
      const gate = hoursGate(placement.hours);
      if (!gate.open) {
        return yield* conflictError(
          `${gate.reason} Recorded ${minutesLabel(placement.hours.recordedMinutes)}.`
        );
      }
    }
    return {
      declaredType: template.declaredType,
      documentId: template.documentId,
      expiresIn: signedLinkSeconds,
      fileName: template.document.fileName,
      instructions: template.instructions,
      kind: template.kind,
      label: ojtTemplateLabels[template.kind],
      publishedAt: template.publishedAt,
      sizeBytes: template.document.sizeBytes,
      storageKey: template.storageKey,
      version: template.version,
    };
  }
);

/**
 * The adviser publishes one version of one template.
 * The previous current version retires in the same transaction.
 */
export const publishOjtTemplate = Effect.fn("placements.publishOjtTemplate")(
  function* publishOjtTemplate(input: {
    actor: Actor;
    documentId: string;
    instructions: string;
    kind: OjtTemplateKind;
    sectionCourseId: string;
  }) {
    yield* authorize({
      action: "upload",
      actor: input.actor,
      resource: "document",
      targetId: input.sectionCourseId,
      targetType: "section_course",
    });
    if (input.actor.role !== "adviser") {
      return yield* forbiddenError("Only the adviser publishes a template.");
    }
    const problem = templateInstructionsProblem(input.instructions);
    if (problem) {
      return yield* validationError(problem);
    }
    if (input.documentId.trim().length === 0) {
      return yield* validationError("Attach the template file.");
    }
    const repository = yield* OjtTemplateRepository;
    const row = yield* repository.publishTemplate({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      documentId: input.documentId.trim(),
      instructions: input.instructions.trim(),
      kind: input.kind,
      sectionCourseId: input.sectionCourseId,
    });
    return { ...row, label: ojtTemplateLabels[row.kind] };
  }
);
