import type { AnnouncementRow } from "@core/modules/placements/domain/announcement";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

import type { PlacementError } from "../placement-errors";

export interface AnnouncementRepositoryContract {
  readonly adviserSectionCourseIds: (input: {
    adviserId: string;
  }) => Effect.Effect<string[], PlacementError, TransactionService>;
  readonly listAdviserAnnouncements: (input: {
    adviserId: string;
    now: Date;
  }) => Effect.Effect<AnnouncementRow[], PlacementError, TransactionService>;

  readonly listSectionAnnouncements: (input: {
    now: Date;
    userId: string;
  }) => Effect.Effect<AnnouncementRow[], PlacementError, TransactionService>;

  readonly postAnnouncement: (input: {
    actorId: string;
    actorRole: string;
    body: string;
    endsAt: Date | null;
    requiresAcknowledgment: boolean;
    sectionCourseId: string;
    title: string;
  }) => Effect.Effect<AnnouncementRow, PlacementError, TransactionService>;

  readonly readAdviserAnnouncement: (input: {
    adviserId: string;
    announcementId: string;
  }) => Effect.Effect<
    AnnouncementRow | null,
    PlacementError,
    TransactionService
  >;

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
  }) => Effect.Effect<AnnouncementRow, PlacementError, TransactionService>;

  readonly removeAnnouncement: (input: {
    actorId: string;
    actorRole: string;
    announcementId: string;
    reason: string;
  }) => Effect.Effect<AnnouncementRow, PlacementError, TransactionService>;
}

export class AnnouncementRepository extends Context.Service<
  AnnouncementRepository,
  AnnouncementRepositoryContract
>()("catalyst-v2/placements/AnnouncementRepository") {}
