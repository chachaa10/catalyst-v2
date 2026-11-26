import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type { OjtTemplateKind } from "../../domain/ojt-template";
import type { FileRef } from "../../domain/placement-views";

/** One current template. A retired version never appears in this shape. */
export interface OjtTemplateRow {
  document: FileRef;
  instructions: string;
  kind: OjtTemplateKind;
  publishedAt: string;
  version: number;
}

/** The download needs the store key. The web layer signs the short link. */
export interface OjtTemplateFile extends OjtTemplateRow {
  declaredType: string;
  documentId: string;
  scanStatus: string;
  storageKey: string;
}

export interface PublishTemplateInput {
  actorId: string;
  actorRole: string;
  documentId: string;
  instructions: string;
  kind: OjtTemplateKind;
  sectionCourseId: string;
}

export interface OjtTemplateRepositoryShape {
  readonly findCurrentTemplate: (input: {
    kind: OjtTemplateKind;
    sectionCourseIds: readonly string[];
  }) => Effect.Effect<OjtTemplateFile | null, AppError>;
  readonly listCurrentTemplates: (input: {
    sectionCourseIds: readonly string[];
  }) => Effect.Effect<OjtTemplateRow[], AppError>;
  /** Publish one version and retire the previous current version. */
  readonly publishTemplate: (
    input: PublishTemplateInput
  ) => Effect.Effect<OjtTemplateRow, AppError>;
  /** The section courses of the actor: own enrollment, or own assignment. */
  readonly scopedSectionCourseIds: (input: {
    role: "adviser" | "student";
    userId: string;
  }) => Effect.Effect<string[], AppError>;
}

export class OjtTemplateRepository extends Context.Service<
  OjtTemplateRepository,
  OjtTemplateRepositoryShape
>()("catalyst-v2/placements/OjtTemplateRepository") {}
