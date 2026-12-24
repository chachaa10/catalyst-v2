import type { IdentityError } from "@core/modules/identity/application/identity-errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface AdviserDeactivationGuardContract {
  readonly blockersFor: (adviserId: string) => Effect.Effect<
    {
      readonly activeAssignments: number;
      readonly unfinishedPlacements: number;
    },
    IdentityError
  >;
}

export class AdviserDeactivationGuard extends Context.Service<
  AdviserDeactivationGuard,
  AdviserDeactivationGuardContract
>()("catalyst-v2/identity/AdviserDeactivationGuard") {}
