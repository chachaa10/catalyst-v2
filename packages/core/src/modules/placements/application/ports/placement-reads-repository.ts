import type { PlacementError } from "@core/modules/placements/application/placement-errors";
import type {
  AdviserPlacementRow,
  AdviserQueueCounts,
  NarrativeHistoryRow,
  NarrativeQueueRow,
  SectionCourseContext,
  StudentPlacementView,
  WarSubmissionHistoryRow,
  WarWeekView,
} from "@core/modules/placements/domain/placement-views";
import { Context } from "effect";
import type { Effect } from "effect";

export interface AdviserScopedRead {
  adviserId: string;
}

export interface AdviserQueueRead {
  counts: AdviserQueueCounts;
  narratives: NarrativeQueueRow[];
  war: WarWeekView[];
}

export interface PlacementReadsRepositoryContract {
  readonly listAdviserPlacements: (
    input: AdviserScopedRead
  ) => Effect.Effect<AdviserPlacementRow[], PlacementError>;
  readonly listAdviserSectionContexts: (input: {
    userId: string;
  }) => Effect.Effect<SectionCourseContext[], PlacementError>;
  readonly listAdviserQueue: (input: {
    adviserId: string;
    limit?: number;
  }) => Effect.Effect<AdviserQueueRead, PlacementError>;
  readonly listNarrativeHistory: (input: {
    adviserId: string | null;
    placementId: string;
  }) => Effect.Effect<NarrativeHistoryRow[], PlacementError>;
  readonly listStudentSectionContexts: (input: {
    userId: string;
  }) => Effect.Effect<SectionCourseContext[], PlacementError>;
  readonly listWarWeeks: (input: {
    adviserId: string | null;
    placementId: string;
  }) => Effect.Effect<WarWeekView[], PlacementError>;

  readonly listWarSubmissions: (input: {
    adviserId: string | null;
    reportId: string;
  }) => Effect.Effect<WarSubmissionHistoryRow[], PlacementError>;

  readonly readStudentPlacement: (input: {
    userId: string;
  }) => Effect.Effect<StudentPlacementView | null, PlacementError>;
  readonly readWarWeek: (input: {
    adviserId: string | null;
    reportId: string;
  }) => Effect.Effect<WarWeekView | null, PlacementError>;
}

export class PlacementReadsRepository extends Context.Service<
  PlacementReadsRepository,
  PlacementReadsRepositoryContract
>()("catalyst-v2/placements/PlacementReadsRepository") {}
