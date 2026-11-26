import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type { PlacementStatus } from "../../domain/placement-policy";

export interface PlacementRow {
  adviserId: string;
  adviserName: string;
  companyName: string;
  endsAt: string;
  id: string;
  startsAt: string;
  status: PlacementStatus;
  studentCode: string;
}

export interface PlacementTimeTotals {
  approvedHours: number;
  courseHours: number;
}

export interface EvaluationSummary {
  evaluatorRole: string;
  id: string;
  status: string;
}

export interface AdviserOption {
  id: string;
  name: string;
}

export interface PlacementDetail extends PlacementRow {
  companyId: string;
  completionId: string | null;
  completionStatus: string;
  employerConfirmed: boolean;
  evaluations: EvaluationSummary[];
  profileId: string;
  programId: string;
  sectionCourseId: string;
  supervisorName: string | null;
  termId: string;
  totals: PlacementTimeTotals;
}

/**
 * `not_found` marks a missing record. `state_blocked` marks a record whose
 * state refuses the action. The use case turns the tag into the error.
 */
export type PlacementWrite<A> =
  | { failure: "not_found" | "state_blocked" }
  | { value: A };

/** The result of an end, for both the earlier and the LCC placement. */
export interface PlacementEnd {
  endedAt: string;
  endedReason: string;
  id: string;
  status: PlacementStatus;
}

export interface PlacementsRepositoryShape {
  readonly endPlacement: (input: {
    actorId: string;
    effectiveDate: Date;
    placementId: string;
    reason: string;
  }) => Effect.Effect<PlacementWrite<PlacementEnd>, AppError>;
  readonly getPlacement: (
    id: string
  ) => Effect.Effect<PlacementDetail | null, AppError>;
  readonly listAdvisers: () => Effect.Effect<AdviserOption[], AppError>;
  readonly listPlacements: (query: {
    search: string;
    status?: PlacementStatus;
  }) => Effect.Effect<PlacementRow[], AppError>;
  readonly movePlacement: (input: {
    actorId: string;
    adviserId: string;
    placementId: string;
    reason: string;
  }) => Effect.Effect<PlacementWrite<PlacementDetail>, AppError>;
}

export class PlacementsRepository extends Context.Service<
  PlacementsRepository,
  PlacementsRepositoryShape
>()("catalyst-v2/placements/PlacementsRepository") {}
