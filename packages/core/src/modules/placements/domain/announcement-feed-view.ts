export type AnnouncementFilterAudience = "school" | "adviser";

export type AnnouncementAvailability = "active" | "archived" | "expired";

export interface AnnouncementAttachmentSummary {
  fileName: string;
  fileSlug: string;
  sizeBytes: number;
}

export interface AnnouncementFeedResult {
  active: AnnouncementFeedItem[];
  archived: AnnouncementFeedItem[];
  counts: { active: number; archived: number };
}

export interface AnnouncementFeedRecord {
  acknowledgedAt: string | null;
  archiveReason: string | null;
  archivedAt: string | null;
  authorId: string;
  authorName: string;
  authorRole: string;
  body: string;
  expiresAt: string | null;
  programAbbreviation: string | null;
  programName: string | null;
  publishAt: string;
  readAt: string | null;
  requiresAcknowledgment: boolean;
  scopeType: string;
  sectionName: string | null;
  slug: string;
  status: string;
  termCode: string | null;
  termName: string | null;
  title: string;
  yearLevel: number | null;
  files: AnnouncementAttachmentSummary[];
}

export interface AnnouncementFeedItem {
  acknowledgedAt: string | null;
  archiveReason: string | null;
  archivedAt: string | null;
  attachments: AnnouncementAttachmentSummary[];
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

export interface AnnouncementAudience {
  assignedAdviserId?: string | null;
  filter: "all" | "school" | "adviser";
  query: string;
}

export type AnnouncementAttachmentAccess =
  | { kind: "not_found" }
  | { kind: "infected" }
  | {
      kind: "ready";
      fileName: string;
      sizeBytes: number;
      storageKey: string;
    };

const collapseWhitespace = (value: string) =>
  value.replaceAll(/\s+/gu, " ").trim();

export const excerptOf = (body: string, maxLength = 160) => {
  const text = collapseWhitespace(body);

  return text.length <= maxLength
    ? text
    : `${text.slice(0, maxLength - 1).trimEnd()}…`;
};

export const filterAudienceOf = (input: {
  assignedAdviserId: string | null;
  authorId: string;
  authorRole: string;
}) => {
  if (
    input.authorRole === "adviser" &&
    input.assignedAdviserId !== null &&
    input.authorId === input.assignedAdviserId
  ) {
    return "adviser" satisfies AnnouncementFilterAudience;
  }

  return "school" satisfies AnnouncementFilterAudience;
};

export const scopeLabelOf = (record: {
  programAbbreviation: string | null;
  programName: string | null;
  scopeType: string;
  sectionName: string | null;
  termCode: string | null;
  termName: string | null;
  yearLevel: number | null;
}) => {
  if (record.scopeType === "system_wide") {
    return "School-wide";
  }

  if (record.scopeType === "term") {
    return `Term: ${record.termName ?? record.termCode ?? "Not set"}`;
  }

  if (record.scopeType === "program") {
    return `Program: ${record.programAbbreviation ?? record.programName ?? "Not set"}`;
  }

  if (record.scopeType === "year_level") {
    return `${record.programAbbreviation ?? record.programName ?? "Program"}, Year ${record.yearLevel ?? "Not set"}`;
  }

  if (record.scopeType === "section") {
    return `Section: ${record.sectionName ?? "Not set"}`;
  }

  return "School-wide";
};

export const availabilityOf = (
  record: {
    archivedAt: string | null;
    expiresAt: string | null;
    status: string;
  },
  now: Date
) => {
  if (record.status === "archived" || record.archivedAt !== null) {
    return "archived" satisfies AnnouncementAvailability;
  }

  if (
    record.expiresAt !== null &&
    Date.parse(record.expiresAt) <= now.getTime()
  ) {
    return "expired" satisfies AnnouncementAvailability;
  }

  return "active" satisfies AnnouncementAvailability;
};

export const toAnnouncementFeedItem = (
  record: AnnouncementFeedRecord,
  now: Date,
  assignedAdviserId: string | null = null
) =>
  ({
    acknowledgedAt: record.acknowledgedAt,
    archiveReason: record.archiveReason,
    archivedAt: record.archivedAt,
    attachments: record.files,
    authorName: record.authorName,
    authorRole: record.authorRole,
    availability: availabilityOf(record, now),
    body: record.body,
    excerpt: excerptOf(record.body),
    expiresAt: record.expiresAt,
    filterAudience: filterAudienceOf({
      assignedAdviserId,
      authorId: record.authorId,
      authorRole: record.authorRole,
    }),
    publishAt: record.publishAt,
    readAt: record.readAt,
    requiresAcknowledgment: record.requiresAcknowledgment,
    scopeLabel: scopeLabelOf(record),
    slug: record.slug,
    status: record.status,
    title: record.title,
  }) satisfies AnnouncementFeedItem;

const compareByPublishDesc = (
  left: AnnouncementFeedItem,
  right: AnnouncementFeedItem
) => Date.parse(right.publishAt) - Date.parse(left.publishAt);

const filterItems = (
  items: readonly AnnouncementFeedItem[],
  input: AnnouncementAudience
) => {
  const query = input.query.trim().toLowerCase();

  return items.filter((item) => {
    if (input.filter !== "all" && item.filterAudience !== input.filter) {
      return false;
    }

    if (query.length === 0) {
      return true;
    }

    return (
      item.title.toLowerCase().includes(query) ||
      item.body.toLowerCase().includes(query)
    );
  });
};

export const buildAnnouncementFeed = (
  records: readonly AnnouncementFeedRecord[],
  now: Date,
  input: AnnouncementAudience
) => {
  const assignedAdviserId = input.assignedAdviserId ?? null;

  const items = records.map((record) =>
    toAnnouncementFeedItem(record, now, assignedAdviserId)
  );

  const active = filterItems(
    items
      .filter((item) => item.availability === "active")
      .toSorted(compareByPublishDesc),
    input
  );

  const archived = filterItems(
    items
      .filter((item) => item.availability !== "active")
      .toSorted(compareByPublishDesc),
    input
  );

  return {
    active,
    archived,
    counts: { active: active.length, archived: archived.length },
  } satisfies AnnouncementFeedResult;
};
