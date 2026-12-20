import type { OjtRecordsError } from "@core/modules/ojt-records/application/ojt-records-errors";
import type {
  OjtRecordsDetailFacts,
  OjtRecordsOverviewFacts,
} from "@core/modules/ojt-records/domain/ojt-records-view";
import { Context } from "effect";
import type { Effect } from "effect";

export interface OjtRecordsRepositoryContract {
  readonly readStudentRecordsDetail: (input: {
    placementSlug: string;
    userId: string;
  }) => Effect.Effect<OjtRecordsDetailFacts | null, OjtRecordsError>;
  readonly readStudentRecordsOverview: (input: {
    userId: string;
  }) => Effect.Effect<OjtRecordsOverviewFacts, OjtRecordsError>;
}

export class OjtRecordsRepository extends Context.Service<
  OjtRecordsRepository,
  OjtRecordsRepositoryContract
>()("catalyst-v2/ojt-records/OjtRecordsRepository") {}
