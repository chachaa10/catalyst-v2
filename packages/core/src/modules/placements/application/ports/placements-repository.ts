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
  approvedMinutes: number;
  courseMinutes: number;
}

export interface EvaluationSummary {
  evaluatorRole: string;
  id: string;
  status: string;
}

export interface PlacementDetail extends PlacementRow {
  companyId: string;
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

export interface PlacementsRepositoryShape {
  readonly endPlacement: (input: {
    actorId: string;
    placementId: string;
    reason: string;
  }) => Effect.Effect<PlacementDetail, AppError>;
  readonly getPlacement: (
    id: string
  ) => Effect.Effect<PlacementDetail | null, AppError>;
  readonly listPlacements: (query: {
    search: string;
    status?: PlacementStatus;
  }) => Effect.Effect<PlacementRow[], AppError>;
  readonly overrideCompletion: (input: {
    actorId: string;
    placementId: string;
    reason: string;
  }) => Effect.Effect<PlacementDetail, AppError>;
  readonly reopenEvaluation: (input: {
    actorId: string;
    evaluationId: string;
    reason: string;
  }) => Effect.Effect<{ evaluationId: string; status: string }, AppError>;
}

export class PlacementsRepository extends Context.Service<
  PlacementsRepository,
  PlacementsRepositoryShape
>()("catalyst-v2/placements/PlacementsRepository") {}
