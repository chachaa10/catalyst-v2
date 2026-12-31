import type { PlacementError } from "@core/modules/placements/application/placement-errors";
import type { PlacementWriteOutcome } from "@core/modules/placements/application/placement-writes";
import type { AnnouncementRow } from "@core/modules/placements/domain/announcement";
import { Context } from "effect";
import type { Effect } from "effect";

export interface BroadcastAttachmentInput {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
}

export interface BroadcastFiltersInput {
  programId?: string | undefined;
  sectionId?: string | undefined;
  termId?: string | undefined;
  yearLevel?: number | undefined;
}

export interface BroadcastFileRow {
  fileName: string;
  fileSlug: string;
  sizeBytes: number;
}

export interface BroadcastRow {
  archiveReason: string | null;
  archivedAt: string | null;
  audience: string;
  audienceLabel: string;
  body: string;
  edited: boolean;
  files: BroadcastFileRow[];
  important: boolean;
  programId: string | null;
  publishAt: string;
  sectionId: string | null;
  slug: string;
  status: "archived" | "draft" | "published";
  termId: string | null;
  title: string;
  yearLevel: number | null;
}

export interface DueBroadcast {
  slug: string;
  title: string;
  body: string;
  important: boolean;
  authorId: bigint;
  scheduledAudience: string | null;
  publishAt: Date;
  yearLevel: number | null;
  programId: bigint | null;
  sectionId: bigint | null;
  termId: bigint | null;
}

export interface BroadcastInput {
  attachments?: readonly BroadcastAttachmentInput[] | undefined;
  draft?: boolean | undefined;
  filters?: BroadcastFiltersInput | undefined;
  publishAt?: Date | undefined;
  scheduledSlug?: string | undefined;
  actorId: string;
  role: "admin" | "adviser";
  title: string;
  body: string;
  audience: string;
  important: boolean;
  slug?: string | undefined;
}

export interface BroadcastOptionsResult {
  audiences: { id: string; label: string }[];
  posts: BroadcastRow[];
  drafts: BroadcastRow[];
  scheduled: BroadcastRow[];
  archived: BroadcastRow[];
  filterOptions: {
    programs: { id: string; label: string }[];
    terms: { id: string; label: string }[];
    sections: {
      id: string;
      label: string;
      programId: string;
      termId: string;
      yearLevel: number;
    }[];
  };
}

export interface AnnouncementRepositoryContract {
  readonly dueBroadcasts: (
    now: Date
  ) => Effect.Effect<DueBroadcast[], PlacementError>;
  readonly claimBroadcast: (
    row: DueBroadcast
  ) => Effect.Effect<boolean, PlacementError>;
  readonly staffBroadcasts: (input: { actorId: string }) => Effect.Effect<
    {
      slug: string;
      title: string;
      body: string;
      edited: boolean;
      important: boolean;
    }[],
    PlacementError
  >;
  readonly publishBroadcast: (input: BroadcastInput) => Effect.Effect<
    {
      slug: string;
      label: string;
      recipients: { id: bigint; email: string; announcementEmail: boolean }[];
    } | null,
    PlacementError
  >;
  readonly broadcastOptions: (input: {
    actorId: string;
    role: "admin" | "adviser";
  }) => Effect.Effect<BroadcastOptionsResult, PlacementError>;
  readonly archiveBroadcast: (input: {
    actorId: string;
    reason: string;
    slug: string;
  }) => Effect.Effect<boolean, PlacementError>;
  readonly setBroadcastEmail: (input: {
    actorId: string;
    enabled: boolean;
  }) => Effect.Effect<boolean, PlacementError>;

  readonly adviserSectionCourseIds: (input: {
    adviserId: string;
  }) => Effect.Effect<string[], PlacementError>;
  readonly listAdviserAnnouncements: (input: {
    adviserId: string;
    now: Date;
  }) => Effect.Effect<AnnouncementRow[], PlacementError>;

  readonly listSectionAnnouncements: (input: {
    now: Date;
    userId: string;
  }) => Effect.Effect<AnnouncementRow[], PlacementError>;

  readonly postAnnouncement: (input: {
    actorId: string;
    actorRole: string;
    body: string;
    endsAt: Date | null;
    requiresAcknowledgment: boolean;
    sectionCourseId: string;
    title: string;
  }) => Effect.Effect<PlacementWriteOutcome<AnnouncementRow>, PlacementError>;

  readonly readAdviserAnnouncement: (input: {
    adviserId: string;
    announcementId: string;
  }) => Effect.Effect<AnnouncementRow | null, PlacementError>;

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
  }) => Effect.Effect<PlacementWriteOutcome<AnnouncementRow>, PlacementError>;

  readonly removeAnnouncement: (input: {
    actorId: string;
    actorRole: string;
    announcementId: string;
    reason: string;
  }) => Effect.Effect<PlacementWriteOutcome<AnnouncementRow>, PlacementError>;
}

export class AnnouncementRepository extends Context.Service<
  AnnouncementRepository,
  AnnouncementRepositoryContract
>()("catalyst-v2/placements/AnnouncementRepository") {}
