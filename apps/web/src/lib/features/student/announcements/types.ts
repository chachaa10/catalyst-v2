import type {
  AnnouncementAttachmentSummary,
  AnnouncementFeedItem,
} from "@catalyst-v2/core/placements";

export type {
  AnnouncementAvailability,
  AnnouncementFilterAudience,
} from "@catalyst-v2/core/placements";

export type AnnouncementAttachmentView = AnnouncementAttachmentSummary;

export type AnnouncementItemView = AnnouncementFeedItem;

export interface AnnouncementListFilterState {
  audience: "all" | "school" | "adviser";
  q: string;
  view: "active" | "archive";
}
