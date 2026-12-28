import type { RequirementsError } from "@core/modules/requirements/application/requirements-errors";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";
import type { Effect } from "effect";

export interface PlacementCreditReleaseInput {
  readonly actor: Actor;
  readonly placementId: string;
}

export class PlacementCreditRelease extends Context.Service<
  PlacementCreditRelease,
  {
    readonly reconcile: (
      input: PlacementCreditReleaseInput
    ) => Effect.Effect<void, RequirementsError>;
  }
>()("catalyst-v2/requirements/PlacementCreditRelease") {}
