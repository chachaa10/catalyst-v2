import type { IdentityError } from "@core/modules/identity/application/identity-errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface RepresentativeVacancyOutcome {
  readonly cancelledInterviews: number;
  readonly notifiedStudents: number;
  readonly remindersCancelled: number;
  readonly vacated: boolean;
}

export interface RepresentativeDeactivationContinuityContract {
  readonly vacateFor: (input: {
    actorId: string;
    reason: string;
    userId: string;
  }) => Effect.Effect<RepresentativeVacancyOutcome, IdentityError>;
}

export class RepresentativeDeactivationContinuity extends Context.Service<
  RepresentativeDeactivationContinuity,
  RepresentativeDeactivationContinuityContract
>()("catalyst-v2/identity/RepresentativeDeactivationContinuity") {}
