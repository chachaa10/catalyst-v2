import type { AnnouncementRow } from "@core/modules/placements/domain/announcement";
import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface AnnouncementRepositoryContract {
  readonly adviserSectionCourseIds: (input: {
    adviserId: string;
  }) => Effect.Effect<string[], AppError>;
  readonly listAdviserAnnouncements: (input: {
    adviserId: string;
    now: Date;
  }) => Effect.Effect<AnnouncementRow[], AppError>;

  readonly listSectionAnnouncements: (input: {
    now: Date;
    userId: string;
  }) => Effect.Effect<AnnouncementRow[], AppError>;

  readonly postAnnouncement: (input: {
    actorId: string;
    actorRole: string;
    body: string;
    endsAt: Date | null;
    requiresAcknowledgment: boolean;
    sectionCourseId: string;
    title: string;
  }) => Effect.Effect<AnnouncementRow, AppError>;

  readonly readAdviserAnnouncement: (input: {
    adviserId: string;
    announcementId: string;
  }) => Effect.Effect<AnnouncementRow | null, AppError>;

  readonly updateAnnouncement: (input: {
    actorId: string;
    actorRole: string;
    announcementId: string;
    body: string;
    changed: readonly string[];
    endsAt: Date | null;
    previousTitle: string;
    requiresAcknowledgment?: boolean;
    title: string;
  }) => Effect.Effect<AnnouncementRow, AppError>;

  readonly removeAnnouncement: (input: {
    actorId: string;
    actorRole: string;
    announcementId: string;
    reason: string;
  }) => Effect.Effect<AnnouncementRow, AppError>;
}

export class AnnouncementRepository extends Context.Service<
  AnnouncementRepository,
  AnnouncementRepositoryContract
>()("catalyst-v2/placements/AnnouncementRepository") {}
