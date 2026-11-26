import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type {
  AdviserPlacementRow,
  NarrativeHistoryRow,
  NarrativeQueueRow,
  SectionCourseContext,
  StudentPlacementView,
  WarSubmissionHistoryRow,
  WarWeekView,
} from "../../domain/placement-views";

/**
 * A read scoped to one adviser.
 * `adviserId` limits the row to the placement where the adviser is of record.
 * A read outside that scope returns `null`, and the use case answers not found.
 */
export interface AdviserScopedRead {
  adviserId: string;
}

export interface AdviserQueueRead {
  narratives: NarrativeQueueRow[];
  war: WarWeekView[];
}

export interface PlacementReadsRepositoryShape {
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
  /** The signed revisions of one report, newest first. No draft text. */
  readonly listWarSubmissions: (input: {
    adviserId: string | null;
    reportId: string;
  }) => Effect.Effect<WarSubmissionHistoryRow[], AppError>;
  /** The current active placement, or the latest completed one. */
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
  PlacementReadsRepositoryShape
>()("catalyst-v2/placements/PlacementReadsRepository") {}
