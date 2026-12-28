import type { RequirementsError } from "@core/modules/requirements/application/requirements-errors";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";
import type { Effect } from "effect";

export interface PlacementCreditSummaryFact {
  readonly officialMinutes: number;
  readonly pefUnlocked: boolean;
}

export interface PlacementCreditReadInput {
  readonly actor: Actor;
  readonly placementId: string;
}

export class PlacementCreditReader extends Context.Service<
  PlacementCreditReader,
  {
    readonly readSummary: (
      input: PlacementCreditReadInput
    ) => Effect.Effect<PlacementCreditSummaryFact, RequirementsError>;
  }
>()("catalyst-v2/requirements/PlacementCreditReader") {}
