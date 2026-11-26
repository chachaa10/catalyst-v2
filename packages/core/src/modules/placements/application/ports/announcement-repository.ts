import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type { AnnouncementRow } from "../../domain/announcement";

export interface AnnouncementRepositoryShape {
  /** The section courses where the actor is the adviser. */
  readonly adviserSectionCourseIds: (input: {
    adviserId: string;
  }) => Effect.Effect<string[], AppError>;
  readonly listAdviserAnnouncements: (input: {
    adviserId: string;
    now: Date;
  }) => Effect.Effect<AnnouncementRow[], AppError>;
  /** The posted notices of the student section courses. */
  readonly listSectionAnnouncements: (input: {
    now: Date;
    userId: string;
  }) => Effect.Effect<AnnouncementRow[], AppError>;
  /**
   * Post one notice and queue the student notices in the same transaction.
   * The adapter refuses a section course that the adviser does not hold.
   */
  readonly postAnnouncement: (input: {
    actorId: string;
    actorRole: string;
    body: string;
    endsAt: Date | null;
    sectionCourseId: string;
    title: string;
  }) => Effect.Effect<AnnouncementRow, AppError>;
  /** Close one notice. The row stays and the audit row holds the reason. */
  readonly removeAnnouncement: (input: {
    actorId: string;
    actorRole: string;
    announcementId: string;
    reason: string;
  }) => Effect.Effect<AnnouncementRow, AppError>;
}

export class AnnouncementRepository extends Context.Service<
  AnnouncementRepository,
  AnnouncementRepositoryShape
>()("catalyst-v2/placements/AnnouncementRepository") {}
