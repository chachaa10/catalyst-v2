import type { IdentityError } from "@core/modules/identity/application/identity-errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface AuditorDeactivationRelease {
  readonly cancelledReminders: number;
  readonly released: number;
  readonly waitingRevisions: number;
}

export interface AuditorDeactivationContinuityContract {
  readonly releaseWorkFor: (input: {
    actorId: string;
    auditorId: string;
  }) => Effect.Effect<AuditorDeactivationRelease, IdentityError>;
}

export class AuditorDeactivationContinuity extends Context.Service<
  AuditorDeactivationContinuity,
  AuditorDeactivationContinuityContract
>()("catalyst-v2/identity/AuditorDeactivationContinuity") {}
