import type {
  OjtRecordsDetailFacts,
  OjtRecordsOverviewFacts,
} from "@core/modules/ojt-records/domain/ojt-records-view";
import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface OjtRecordsRepositoryContract {
  readonly readStudentRecordsDetail: (input: {
    placementSlug: string;
    userId: string;
  }) => Effect.Effect<OjtRecordsDetailFacts | null, AppError>;
  readonly readStudentRecordsOverview: (input: {
    userId: string;
  }) => Effect.Effect<OjtRecordsOverviewFacts, AppError>;
}

export class OjtRecordsRepository extends Context.Service<
  OjtRecordsRepository,
  OjtRecordsRepositoryContract
>()("catalyst-v2/ojt-records/OjtRecordsRepository") {}
