export const inboxBodyMaxLength = 4000;

export const inboxAttachmentLimit = 3;

export const inboxViews = ["all", "unread", "closed"] as const;

export type InboxView = (typeof inboxViews)[number];

export const inboxCategories = ["applications", "ojt", "support"] as const;

export type InboxCategory = (typeof inboxCategories)[number];

export const inboxViewLabels: Record<InboxView, string> = {
  all: "All",
  closed: "Closed",
  unread: "Unread",
};

export const inboxCategoryLabels: Record<InboxCategory, string> = {
  applications: "Applications",
  ojt: "My OJT",
  support: "Support",
};

export const inboxAttachmentMimeTypes = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const;

export type InboxAttachmentMimeType = (typeof inboxAttachmentMimeTypes)[number];

export const inboxAttachmentStorageKeyPattern =
  /^files\/\d{4}\/\d{2}\/[0-9a-f-]{36}$/u;

export const inboxChecksumPattern = /^[0-9a-f]{64}$/iu;

export const inboxNoncePattern = /^[A-Za-z0-9-]{8,100}$/u;

export const isInboxView = (
  value: string | null | undefined
): value is InboxView =>
  value === "all" || value === "unread" || value === "closed";

export const isInboxCategory = (
  value: string | null | undefined
): value is InboxCategory =>
  value === "applications" || value === "ojt" || value === "support";

export const isInboxAttachmentMimeType = (
  value: string
): value is InboxAttachmentMimeType =>
  inboxAttachmentMimeTypes.some((type) => type === value);

export const inboxCategoryForSubject = (
  subjectType: string
): InboxCategory | null => {
  switch (subjectType) {
    case "internship_application":
    case "external_placement_request": {
      return "applications";
    }

    case "time_record":
    case "weekly_report":
    case "document_submission":
    case "placement_request": {
      return "ojt";
    }

    case "account_correction":
    case "company_complaint":
    case "announcement": {
      return "support";
    }

    default: {
      return null;
    }
  }
};

export const inboxStatusLabel = (status: string) => {
  if (status === "closed") {
    return "Closed";
  }

  if (status === "archived") {
    return "Archived";
  }

  return "Open";
};

export const threadClosedState = (
  status: string
): "archived" | "closed" | null => {
  if (status === "archived") {
    return "archived";
  }

  if (status === "closed") {
    return "closed";
  }

  return null;
};

export const threadClosedReason = (status: string): string | null => {
  const state = threadClosedState(status);

  if (state === "archived") {
    return "This conversation is archived and read-only. Ask your adviser or the school office to reopen it or start a new request.";
  }

  if (state === "closed") {
    return "This conversation is closed and read-only. Ask your adviser or the school office to reopen it or start a new request.";
  }

  return null;
};

export const previewMessageBody = (
  body: string | null | undefined,
  limit = 120
) => {
  const compact = (body ?? "").replaceAll(/\s+/gu, " ").trim();

  if (compact.length <= limit) {
    return compact;
  }

  return `${compact.slice(0, limit - 1)}…`;
};

export const formatInboxDate = (value: Date) =>
  new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    year: "numeric",
  }).format(value);

export interface InboxAudience {
  readonly name: string;
  readonly role: string;
  readonly userId: string;
}

export type InboxSubjectResolution =
  | { readonly authorized: false }
  | {
      readonly audience: InboxAudience | null;
      readonly authorized: true;
      readonly category: InboxCategory;
      readonly contextLabel: string;
      readonly recordHref: string | null;
      readonly subjectId: string;
      readonly subjectSlug: string;
      readonly threadTitle: string;
    };

export interface InboxParticipantRecord {
  readonly email: string;
  readonly name: string;
  readonly participantRole: string | null;
  readonly role: string;
  readonly userId: string;
}

export interface InboxLastMessageRecord {
  readonly body: string;
  readonly createdAt: string;
  readonly senderId: string;
  readonly senderName: string;
}

export interface InboxThreadCandidateRecord {
  readonly createdAt: string;
  readonly id: string;
  readonly lastMessage: InboxLastMessageRecord | null;
  readonly lastReadAt: string | null;
  readonly participants: InboxParticipantRecord[];
  readonly slug: string;
  readonly status: string;
  readonly subjectId: string;
  readonly subjectSlug: string | null;
  readonly subjectType: string;
  readonly title: string | null;
  readonly unreadCount: number;
  readonly updatedAt: string;
}

export interface InboxAttachmentRecord {
  readonly fileName: string;
  readonly id: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
}

export interface InboxMessageRecord {
  readonly attachments: InboxAttachmentRecord[];
  readonly body: string;
  readonly createdAt: string;
  readonly id: string;
  readonly senderName: string;
  readonly senderRole: string;
  readonly senderId: string;
  readonly slug: string;
}

export interface InboxAttachmentMetaInput {
  readonly checksumSha256: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly storageKey: string;
}

export interface InboxAttachmentView {
  readonly fileName: string;
  readonly id: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
}

export interface InboxMessageView {
  readonly attachments: InboxAttachmentView[];
  readonly body: string;
  readonly createdAt: string;
  readonly id: string;
  readonly isOwn: boolean;
  readonly senderName: string;
  readonly senderRole: string;
  readonly senderId: string;
}

export interface InboxParticipantView {
  readonly name: string;
  readonly participantRole: string | null;
  readonly role: string;
  readonly userId: string;
}

export interface InboxThreadView {
  readonly canReply: boolean;
  readonly closedReason: string | null;
  readonly contextLabel: string;
  readonly id: string;
  readonly messages: InboxMessageView[];
  readonly participants: InboxParticipantView[];
  readonly recordHref: string | null;
  readonly slug: string;
  readonly status: string;
  readonly subjectSlug: string | null;
  readonly subjectType: string;
  readonly title: string;
}

export interface InboxThreadListItem {
  readonly category: InboxCategory;
  readonly contextLabel: string;
  readonly id: string;
  readonly lastMessageAt: string;
  readonly lastMessagePreview: string;
  readonly participantNames: string[];
  readonly recordHref: string | null;
  readonly slug: string;
  readonly status: string;
  readonly title: string;
  readonly unreadCount: number;
}

export interface InboxListView {
  readonly category: InboxCategory | null;
  readonly items: InboxThreadListItem[];
  readonly search: string;
  readonly view: InboxView;
}

export interface InboxContextView {
  readonly contextLabel: string;
  readonly existingThreadSlug: string | null;
  readonly label: string;
  readonly subjectSlug: string;
  readonly subjectType: string;
}

export interface InboxContextCandidate {
  readonly subjectId: string;
  readonly subjectSlug: string;
  readonly subjectType: string;
}

export type InboxStartResult =
  | {
      readonly created: boolean;
      readonly kind: "thread";
      readonly label: string;
      readonly slug: string;
    }
  | { readonly kind: "unavailable"; readonly reason: string };

export interface AnnouncementInquiryContextView {
  readonly authorName: string;
  readonly authorRole: string;
  readonly contextLabel: string;
  readonly existingThreadSlug: string | null;
  readonly existingThreadStatus: string | null;
  readonly recordHref: string;
  readonly subjectSlug: string;
  readonly title: string;
}

export type AnnouncementInquiryContextResult =
  | {
      readonly kind: "ready";
      readonly value: AnnouncementInquiryContextView;
    }
  | { readonly kind: "unavailable"; readonly reason: string };

export interface AnnouncementInquiryThreadResult {
  readonly authorName: string;
  readonly contextLabel: string;
  readonly created: boolean;
  readonly messageId: string;
  readonly slug: string;
  readonly title: string;
}

export type AnnouncementInquiryStartResult =
  | {
      readonly kind: "thread";
      readonly value: AnnouncementInquiryThreadResult;
    }
  | { readonly kind: "unavailable"; readonly reason: string };
