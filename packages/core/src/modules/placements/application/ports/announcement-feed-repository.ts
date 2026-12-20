import type { PlacementError } from "@core/modules/placements/application/placement-errors";
import type {
  AnnouncementAttachmentAccess,
  AnnouncementFeedRecord,
} from "@core/modules/placements/domain/announcement-feed-view";
import { Context } from "effect";
import type { Effect } from "effect";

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
  }) => Effect.Effect<StudentAnnouncementAcknowledgeResult, PlacementError>;
  readonly listStudentAnnouncementFeed: (input: {
    now: Date;
    userId: string;
  }) => Effect.Effect<StudentAnnouncementFeed, PlacementError>;
  readonly markStudentAnnouncementRead: (input: {
    now: Date;
    slug: string;
    userId: string;
  }) => Effect.Effect<StudentAnnouncementDetail | null, PlacementError>;
  readonly openStudentAnnouncementAttachment: (input: {
    announcementSlug: string;
    fileSlug: string;
    now: Date;
    userId: string;
  }) => Effect.Effect<AnnouncementAttachmentAccess, PlacementError>;
  readonly readStudentAnnouncementDetail: (input: {
    now: Date;
    slug: string;
    userId: string;
  }) => Effect.Effect<StudentAnnouncementDetail | null, PlacementError>;
}

export class AnnouncementFeedRepository extends Context.Service<
  AnnouncementFeedRepository,
  AnnouncementFeedRepositoryContract
>()("catalyst-v2/placements/AnnouncementFeedRepository") {}
