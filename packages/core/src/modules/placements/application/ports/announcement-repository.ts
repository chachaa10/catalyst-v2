import type { PlacementError } from "@core/modules/placements/application/placement-errors";
import type { PlacementWriteOutcome } from "@core/modules/placements/application/placement-writes";
import type { AnnouncementRow } from "@core/modules/placements/domain/announcement";
import { Context } from "effect";
import type { Effect } from "effect";

export interface DueBroadcast {
  slug: string;
  title: string;
  body: string;
  important: boolean;
  authorId: bigint;
  scheduledAudience: string | null;
  publishAt: Date;
}

export interface BroadcastInput {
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
  }) => Effect.Effect<
    {
      audiences: { id: string; label: string }[];
      posts: {
        slug: string;
        title: string;
        body: string;
        important: boolean;
        audience: string;
        edited: boolean;
      }[];
    },
    PlacementError
  >;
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
