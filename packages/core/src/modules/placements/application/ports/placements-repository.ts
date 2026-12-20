import type { PlacementStatus } from "@core/modules/placements/domain/placement-policy";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

import type { PlacementError } from "../placement-errors";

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

export interface PlacementViewer {
  readonly companyId: string | null;
  readonly role: string;
  readonly userId: string;
}

export interface AdviserOption {
  id: string;
  name: string;
}

export interface PlacementDetail extends PlacementRow {
  companyId: string | null;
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

export type PlacementWrite<A> =
  | { failure: "not_found" | "state_blocked" }
  | { value: A };

export interface PlacementEnd {
  endedAt: string;
  endedReason: string;
  id: string;
  status: PlacementStatus;
}

export interface PlacementsRepositoryContract {
  readonly endPlacement: (input: {
    actorId: string;
    effectiveDate: Date;
    placementId: string;
    reason: string;
  }) => Effect.Effect<
    PlacementWrite<PlacementEnd>,
    PlacementError,
    TransactionService
  >;
  readonly getPlacement: (
    id: string,
    viewer: PlacementViewer
  ) => Effect.Effect<
    PlacementDetail | null,
    PlacementError,
    TransactionService
  >;
  readonly listAdvisers: (
    input: Record<string, never>
  ) => Effect.Effect<AdviserOption[], PlacementError, TransactionService>;
  readonly listPlacements: (query: {
    search: string;
    status?: PlacementStatus;
    viewer: PlacementViewer;
  }) => Effect.Effect<PlacementRow[], PlacementError, TransactionService>;
}

export class PlacementsRepository extends Context.Service<
  PlacementsRepository,
  PlacementsRepositoryContract
>()("catalyst-v2/placements/PlacementsRepository") {}
