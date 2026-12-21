import type { PlacementError } from "@core/modules/placements/application/placement-errors";
import type {
  StudentRecordsPlacementFacts,
  StudentScheduleFacts,
} from "@core/modules/placements/domain/records-placement-view";
import { Context } from "effect";
import type { Effect } from "effect";

export interface RecordsPlacementRepositoryContract {
  readonly readStudentPlacement: (input: {
    userId: string;
  }) => Effect.Effect<StudentRecordsPlacementFacts | null, PlacementError>;
  readonly readStudentSchedule: (input: {
    userId: string;
  }) => Effect.Effect<StudentScheduleFacts, PlacementError>;
}

export class RecordsPlacementRepository extends Context.Service<
  RecordsPlacementRepository,
  RecordsPlacementRepositoryContract
>()("catalyst-v2/placements/RecordsPlacementRepository") {}
