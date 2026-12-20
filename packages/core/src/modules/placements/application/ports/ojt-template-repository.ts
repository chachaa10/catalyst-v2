import type { OjtTemplateKind } from "@core/modules/placements/domain/ojt-template";
import type { FileRef } from "@core/modules/placements/domain/placement-views";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

import type { PlacementError } from "../placement-errors";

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
  }) => Effect.Effect<
    OjtTemplateFile | null,
    PlacementError,
    TransactionService
  >;
  readonly listCurrentTemplates: (input: {
    sectionCourseIds: readonly string[];
  }) => Effect.Effect<OjtTemplateRow[], PlacementError, TransactionService>;

  readonly publishTemplate: (
    input: PublishTemplateInput
  ) => Effect.Effect<OjtTemplateRow, PlacementError, TransactionService>;

  readonly scopedSectionCourseIds: (input: {
    role: "adviser" | "student";
    userId: string;
  }) => Effect.Effect<string[], PlacementError, TransactionService>;
}

export class OjtTemplateRepository extends Context.Service<
  OjtTemplateRepository,
  OjtTemplateRepositoryContract
>()("catalyst-v2/placements/OjtTemplateRepository") {}
