import type {
  StudentRecordsPlacementFacts,
  StudentScheduleFacts,
} from "@core/modules/placements/domain/records-placement-view";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

import type { PlacementError } from "../placement-errors";

export interface RecordsPlacementRepositoryContract {
  readonly readStudentPlacement: (input: {
    userId: string;
  }) => Effect.Effect<
    StudentRecordsPlacementFacts | null,
    PlacementError,
    TransactionService
  >;
  readonly readStudentSchedule: (input: {
    userId: string;
  }) => Effect.Effect<StudentScheduleFacts, PlacementError, TransactionService>;
}

export class RecordsPlacementRepository extends Context.Service<
  RecordsPlacementRepository,
  RecordsPlacementRepositoryContract
>()("catalyst-v2/placements/RecordsPlacementRepository") {}
