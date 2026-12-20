export type AnnouncementFilterAudience = "school" | "adviser";

export type AnnouncementAvailability = "active" | "archived" | "expired";

export interface AnnouncementAttachmentView {
  fileName: string;
  fileSlug: string;
  sizeBytes: number;
}

export interface AnnouncementItemView {
  acknowledgedAt: string | null;
  archiveReason: string | null;
  archivedAt: string | null;
  attachments: AnnouncementAttachmentView[];
  authorName: string;
  authorRole: string;
  availability: AnnouncementAvailability;
  body: string;
  excerpt: string;
  expiresAt: string | null;
  filterAudience: AnnouncementFilterAudience;
  publishAt: string;
  readAt: string | null;
  requiresAcknowledgment: boolean;
  scopeLabel: string;
  slug: string;
  status: string;
  title: string;
}

export interface AnnouncementListFilterState {
  audience: "all" | "school" | "adviser";
  q: string;
  view: "active" | "archive";
}
