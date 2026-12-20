import type {
  AdviserPlacementRow,
  NarrativeHistoryRow,
  NarrativeQueueRow,
  SectionCourseContext,
  StudentPlacementView,
  WarSubmissionHistoryRow,
  WarWeekView,
} from "@core/modules/placements/domain/placement-views";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

import type { PlacementError } from "../placement-errors";

export interface AdviserScopedRead {
  adviserId: string;
}

export interface AdviserQueueRead {
  narratives: NarrativeQueueRow[];
  war: WarWeekView[];
}

export interface PlacementReadsRepositoryContract {
  readonly listAdviserPlacements: (
    input: AdviserScopedRead
  ) => Effect.Effect<AdviserPlacementRow[], PlacementError, TransactionService>;
  readonly listAdviserSectionContexts: (input: {
    userId: string;
  }) => Effect.Effect<
    SectionCourseContext[],
    PlacementError,
    TransactionService
  >;
  readonly listAdviserQueue: (
    input: AdviserScopedRead
  ) => Effect.Effect<AdviserQueueRead, PlacementError, TransactionService>;
  readonly listNarrativeHistory: (input: {
    adviserId: string | null;
    placementId: string;
  }) => Effect.Effect<
    NarrativeHistoryRow[],
    PlacementError,
    TransactionService
  >;
  readonly listStudentSectionContexts: (input: {
    userId: string;
  }) => Effect.Effect<
    SectionCourseContext[],
    PlacementError,
    TransactionService
  >;
  readonly listWarWeeks: (input: {
    adviserId: string | null;
    placementId: string;
  }) => Effect.Effect<WarWeekView[], PlacementError, TransactionService>;

  readonly listWarSubmissions: (input: {
    adviserId: string | null;
    reportId: string;
  }) => Effect.Effect<
    WarSubmissionHistoryRow[],
    PlacementError,
    TransactionService
  >;

  readonly readStudentPlacement: (input: {
    userId: string;
  }) => Effect.Effect<
    StudentPlacementView | null,
    PlacementError,
    TransactionService
  >;
  readonly readWarWeek: (input: {
    adviserId: string | null;
    reportId: string;
  }) => Effect.Effect<WarWeekView | null, PlacementError, TransactionService>;
}

export class PlacementReadsRepository extends Context.Service<
  PlacementReadsRepository,
  PlacementReadsRepositoryContract
>()("catalyst-v2/placements/PlacementReadsRepository") {}
