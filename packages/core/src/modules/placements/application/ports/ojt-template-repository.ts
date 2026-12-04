import type { OjtTemplateKind } from "@core/modules/placements/domain/ojt-template";
import type { FileRef } from "@core/modules/placements/domain/placement-views";
import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface OjtTemplateRow {
  document: FileRef;
  instructions: string;
  kind: OjtTemplateKind;
  publishedAt: string;
  version: number;
}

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

export interface OjtTemplateRepositoryContract {
  readonly findCurrentTemplate: (input: {
    kind: OjtTemplateKind;
    sectionCourseIds: readonly string[];
  }) => Effect.Effect<OjtTemplateFile | null, AppError>;
  readonly listCurrentTemplates: (input: {
    sectionCourseIds: readonly string[];
  }) => Effect.Effect<OjtTemplateRow[], AppError>;

  readonly publishTemplate: (
    input: PublishTemplateInput
  ) => Effect.Effect<OjtTemplateRow, AppError>;

  readonly scopedSectionCourseIds: (input: {
    role: "adviser" | "student";
    userId: string;
  }) => Effect.Effect<string[], AppError>;
}

export class OjtTemplateRepository extends Context.Service<
  OjtTemplateRepository,
  OjtTemplateRepositoryContract
>()("catalyst-v2/placements/OjtTemplateRepository") {}
