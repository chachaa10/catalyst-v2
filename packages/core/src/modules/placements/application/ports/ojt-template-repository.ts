import type { PlacementError } from "@core/modules/placements/application/placement-errors";
import type { PlacementWriteOutcome } from "@core/modules/placements/application/placement-writes";
import type {
  OjtTemplateKind,
  OjtTemplateVariant,
} from "@core/modules/placements/domain/ojt-template";
import type { FileRef } from "@core/modules/placements/domain/placement-views";
import { Context } from "effect";
import type { Effect } from "effect";

export interface OjtTemplateRow {
  document: FileRef;
  instructions: string;
  kind: OjtTemplateKind;
  publishedAt: string;
  variant?: OjtTemplateVariant | null | undefined;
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
  variant?: OjtTemplateVariant | null | undefined;
}

export interface OjtTemplateRepositoryContract {
  readonly findCurrentTemplate: (input: {
    kind: OjtTemplateKind;
    sectionCourseIds: readonly string[];
    variant?: OjtTemplateVariant | null | undefined;
  }) => Effect.Effect<OjtTemplateFile | null, PlacementError>;
  readonly listCurrentTemplates: (input: {
    sectionCourseIds: readonly string[];
  }) => Effect.Effect<OjtTemplateRow[], PlacementError>;

  readonly publishTemplate: (
    input: PublishTemplateInput
  ) => Effect.Effect<PlacementWriteOutcome<OjtTemplateRow>, PlacementError>;

  readonly scopedSectionCourseIds: (input: {
    role: "adviser" | "student";
    userId: string;
  }) => Effect.Effect<string[], PlacementError>;
}

export class OjtTemplateRepository extends Context.Service<
  OjtTemplateRepository,
  OjtTemplateRepositoryContract
>()("catalyst-v2/placements/OjtTemplateRepository") {}
