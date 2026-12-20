import type {
  OjtRecordsDetailFacts,
  OjtRecordsOverviewFacts,
} from "@core/modules/ojt-records/domain/ojt-records-view";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

import type { OjtRecordsError } from "../ojt-records-errors";

export interface OjtRecordsRepositoryContract {
  readonly readStudentRecordsDetail: (input: {
    placementSlug: string;
    userId: string;
  }) => Effect.Effect<
    OjtRecordsDetailFacts | null,
    OjtRecordsError,
    TransactionService
  >;
  readonly readStudentRecordsOverview: (input: {
    userId: string;
  }) => Effect.Effect<
    OjtRecordsOverviewFacts,
    OjtRecordsError,
    TransactionService
  >;
}

export class OjtRecordsRepository extends Context.Service<
  OjtRecordsRepository,
  OjtRecordsRepositoryContract
>()("catalyst-v2/ojt-records/OjtRecordsRepository") {}
