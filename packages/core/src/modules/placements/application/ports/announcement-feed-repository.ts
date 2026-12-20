import type {
  AnnouncementAttachmentAccess,
  AnnouncementFeedRecord,
} from "@core/modules/placements/domain/announcement-feed-view";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

import type { PlacementError } from "../placement-errors";

export interface StudentAnnouncementFeed {
  assignedAdviserId: string | null;
  records: AnnouncementFeedRecord[];
}

export interface StudentAnnouncementDetail {
  assignedAdviserId: string | null;
  record: AnnouncementFeedRecord;
}

export type StudentAnnouncementAcknowledgeResult =
  | { kind: "not_found" }
  | { kind: "not_required" }
  | { kind: "not_active" }
  | ({ kind: "acknowledged" } & StudentAnnouncementDetail);

export interface AnnouncementFeedRepositoryContract {
  readonly acknowledgeStudentAnnouncement: (input: {
    now: Date;
    slug: string;
    userId: string;
  }) => Effect.Effect<
    StudentAnnouncementAcknowledgeResult,
    PlacementError,
    TransactionService
  >;
  readonly listStudentAnnouncementFeed: (input: {
    now: Date;
    userId: string;
  }) => Effect.Effect<
    StudentAnnouncementFeed,
    PlacementError,
    TransactionService
  >;
  readonly markStudentAnnouncementRead: (input: {
    now: Date;
    slug: string;
    userId: string;
  }) => Effect.Effect<
    StudentAnnouncementDetail | null,
    PlacementError,
    TransactionService
  >;
  readonly openStudentAnnouncementAttachment: (input: {
    announcementSlug: string;
    fileSlug: string;
    now: Date;
    userId: string;
  }) => Effect.Effect<
    AnnouncementAttachmentAccess,
    PlacementError,
    TransactionService
  >;
  readonly readStudentAnnouncementDetail: (input: {
    now: Date;
    slug: string;
    userId: string;
  }) => Effect.Effect<
    StudentAnnouncementDetail | null,
    PlacementError,
    TransactionService
  >;
}

export class AnnouncementFeedRepository extends Context.Service<
  AnnouncementFeedRepository,
  AnnouncementFeedRepositoryContract
>()("catalyst-v2/placements/AnnouncementFeedRepository") {}
