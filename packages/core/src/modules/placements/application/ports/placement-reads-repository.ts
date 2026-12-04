import type {
  AdviserPlacementRow,
  NarrativeHistoryRow,
  NarrativeQueueRow,
  SectionCourseContext,
  StudentPlacementView,
  WarSubmissionHistoryRow,
  WarWeekView,
} from "@core/modules/placements/domain/placement-views";
import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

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
  ) => Effect.Effect<AdviserPlacementRow[], AppError>;
  readonly listAdviserSectionContexts: (input: {
    userId: string;
  }) => Effect.Effect<SectionCourseContext[], AppError>;
  readonly listAdviserQueue: (
    input: AdviserScopedRead
  ) => Effect.Effect<AdviserQueueRead, AppError>;
  readonly listNarrativeHistory: (input: {
    adviserId: string | null;
    placementId: string;
  }) => Effect.Effect<NarrativeHistoryRow[], AppError>;
  readonly listStudentSectionContexts: (input: {
    userId: string;
  }) => Effect.Effect<SectionCourseContext[], AppError>;
  readonly listWarWeeks: (input: {
    adviserId: string | null;
    placementId: string;
  }) => Effect.Effect<WarWeekView[], AppError>;

  readonly listWarSubmissions: (input: {
    adviserId: string | null;
    reportId: string;
  }) => Effect.Effect<WarSubmissionHistoryRow[], AppError>;

  readonly readStudentPlacement: (input: {
    userId: string;
  }) => Effect.Effect<StudentPlacementView | null, AppError>;
  readonly readWarWeek: (input: {
    adviserId: string | null;
    reportId: string;
  }) => Effect.Effect<WarWeekView | null, AppError>;
}

export class PlacementReadsRepository extends Context.Service<
  PlacementReadsRepository,
  PlacementReadsRepositoryContract
>()("catalyst-v2/placements/PlacementReadsRepository") {}
