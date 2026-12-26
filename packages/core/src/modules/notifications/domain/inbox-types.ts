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

export const inboxCategoryForSubject = (subjectType: string) => {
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

export const threadClosedState = (status: string) => {
  if (status === "archived") {
    return "archived";
  }

  if (status === "closed") {
    return "closed";
  }

  return null;
};

export const threadClosedReason = (status: string) => {
  const state = threadClosedState(status);

  if (state === "archived") {
    return "This conversation is archived and read-only. Ask your adviser or the school office to reopen it or start a new request.";
  }

  if (state === "closed") {
    return "This conversation is closed and read-only. Ask your adviser or the school office to reopen it or start a new request.";
  }

  return null;
};

export type InboxParticipantRole =
  | "requester"
  | "reviewer"
  | "adviser"
  | "company_representative"
  | "student"
  | "auditor"
  | "admin";

export const inboxParticipantRoleFor = (role: string) => {
  if (role === "adviser") {
    return "adviser" as const;
  }

  if (role === "admin") {
    return "admin" as const;
  }

  if (role === "auditor") {
    return "auditor" as const;
  }

  if (role === "company_representative") {
    return "company_representative" as const;
  }

  return "reviewer" as const;
};

export const placementRequestTypeLabel = (value: string) => {
  switch (value) {
    case "cancellation": {
      return "Cancellation";
    }

    case "termination": {
      return "Termination";
    }

    case "transfer": {
      return "Transfer";
    }

    case "detail_correction": {
      return "Detail correction";
    }

    default: {
      return "Placement";
    }
  }
};

export interface AnnouncementEnrollmentFacts {
  readonly programId: bigint;
  readonly sectionId: bigint | null;
  readonly termId: bigint;
  readonly yearLevel: number;
}

export interface AnnouncementScopeFacts {
  readonly programId: bigint | null;
  readonly scopeType: string;
  readonly sectionId: bigint | null;
  readonly termId: bigint | null;
  readonly yearLevel: number | null;
}

export const announcementMatchesEnrollment = (
  record: AnnouncementScopeFacts,
  enrollment: AnnouncementEnrollmentFacts
) => {
  if (record.scopeType === "system_wide") {
    return true;
  }

  if (record.scopeType === "term") {
    return record.termId === enrollment.termId;
  }

  if (record.scopeType === "section") {
    return (
      record.sectionId !== null && record.sectionId === enrollment.sectionId
    );
  }

  if (record.scopeType === "year_level") {
    return (
      record.programId === enrollment.programId &&
      record.yearLevel === enrollment.yearLevel &&
      (record.termId === null || record.termId === enrollment.termId)
    );
  }

  return (
    record.programId === enrollment.programId &&
    (record.termId === null || record.termId === enrollment.termId)
  );
};

export interface AnnouncementConversationFacts {
  readonly archivedAt: Date | null;
  readonly publishAt: Date;
  readonly status: string;
}

export const announcementConversationAvailability = (
  record: AnnouncementConversationFacts,
  input: { now: Date; purpose?: "inbox" | "inquiry" | undefined }
) => {
  const archived = record.status === "archived" || record.archivedAt !== null;

  const available =
    record.status === "published" || record.status === "archived";

  return (
    available &&
    record.publishAt.getTime() <= input.now.getTime() &&
    !(input.purpose === "inquiry" && archived)
  );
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
  readonly email: string;
  readonly name: string;
  readonly role: string;
  readonly userId: string;
}

export interface InboxParticipantSeed {
  readonly participantRole: InboxParticipantRole;
  readonly userId: string;
}

export type InboxSubjectResolution =
  | { readonly authorized: false }
  | {
      readonly audience: InboxAudience | null;
      readonly authorized: true;
      readonly canAttach: boolean;
      readonly canReply: boolean;
      readonly category: InboxCategory;
      readonly contextLabel: string;
      readonly participants: readonly InboxParticipantSeed[] | null;
      readonly recordHref: string | null;
      readonly subjectId: string;
      readonly subjectSlug: string;
      readonly threadTitle: string;
      readonly visibleParticipantIds: readonly string[] | null;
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
  readonly canAttach: boolean;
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

const authorizedSubject = (input: {
  audience: InboxAudience | null;
  canAttach?: boolean | undefined;
  canReply?: boolean | undefined;
  category: InboxCategory;
  contextLabel: string;
  participants?: readonly InboxParticipantSeed[] | null | undefined;
  recordHref: string;
  subjectId: string;
  subjectSlug: string;
  threadTitle: string;
  visibleParticipantIds?: readonly string[] | null | undefined;
}) =>
  ({
    audience: input.audience,
    authorized: true,
    canAttach: input.canAttach ?? true,
    canReply: input.canReply ?? true,
    category: input.category,
    contextLabel: input.contextLabel,
    participants: input.participants ?? null,
    recordHref: input.recordHref,
    subjectId: input.subjectId,
    subjectSlug: input.subjectSlug,
    threadTitle: input.threadTitle,
    visibleParticipantIds: input.visibleParticipantIds ?? null,
  }) satisfies InboxSubjectResolution;

export const inboxApplicationSubject = (input: {
  applicationId: string;
  applicationSlug: string;
  audience: InboxAudience | null;
  canAttach?: boolean | undefined;
  canReply?: boolean | undefined;
  companyName: string;
  participants?: readonly InboxParticipantSeed[] | null | undefined;
  positionTitle: string;
  recordHref?: string | undefined;
  visibleParticipantIds?: readonly string[] | null | undefined;
}) =>
  authorizedSubject({
    audience: input.audience,
    canAttach: input.canAttach,
    canReply: input.canReply,
    category: "applications",
    contextLabel: `${input.companyName} · ${input.positionTitle}`,
    participants: input.participants,
    recordHref:
      input.recordHref ?? `/student/applications/${input.applicationSlug}`,
    subjectId: input.applicationId,
    subjectSlug: input.applicationSlug,
    threadTitle: `Application · ${input.positionTitle}`,
    visibleParticipantIds: input.visibleParticipantIds,
  });

export const inboxExternalPlacementSubject = (input: {
  audience: InboxAudience | null;
  companyName: string;
  positionTitle: string;
  requestId: string;
  requestSlug: string;
}) =>
  authorizedSubject({
    audience: input.audience,
    category: "applications",
    contextLabel: `${input.companyName} · ${input.positionTitle}`,
    recordHref: `/student/external/${input.requestSlug}`,
    subjectId: input.requestId,
    subjectSlug: input.requestSlug,
    threadTitle: `External internship · ${input.companyName}`,
  });

export const inboxWeeklyReportSubject = (input: {
  audience: InboxAudience | null;
  companyName: string;
  reportId: string;
  reportSlug: string;
  weekStartDate: Date;
}) => {
  const weekLabel = formatInboxDate(input.weekStartDate);

  return authorizedSubject({
    audience: input.audience,
    category: "ojt",
    contextLabel: `${input.companyName} · Weekly report week of ${weekLabel}`,
    recordHref: "/student/war",
    subjectId: input.reportId,
    subjectSlug: input.reportSlug,
    threadTitle: `Weekly report review · Week of ${weekLabel}`,
  });
};

export const inboxTimeRecordSubject = (input: {
  audience: InboxAudience | null;
  companyName: string;
  recordId: string;
  recordSlug: string;
  workDate: Date;
}) => {
  const dateLabel = formatInboxDate(input.workDate);

  return authorizedSubject({
    audience: input.audience,
    category: "ojt",
    contextLabel: `${input.companyName} · Time record ${dateLabel}`,
    recordHref: "/student/time-records",
    subjectId: input.recordId,
    subjectSlug: input.recordSlug,
    threadTitle: `Time record question · ${dateLabel}`,
  });
};

export const inboxDocumentSubmissionSubject = (input: {
  audience: InboxAudience | null;
  companyName: string;
  requirementName: string;
  submissionId: string;
  submissionSlug: string;
}) =>
  authorizedSubject({
    audience: input.audience,
    category: "ojt",
    contextLabel: `${input.companyName} · ${input.requirementName}`,
    recordHref: "/student/requirements",
    subjectId: input.submissionId,
    subjectSlug: input.submissionSlug,
    threadTitle: `Document review · ${input.requirementName}`,
  });

export const inboxPlacementRequestSubject = (input: {
  audience: InboxAudience | null;
  companyName: string;
  requestId: string;
  requestSlug: string;
  requestType: string;
}) => {
  const label = placementRequestTypeLabel(input.requestType);

  return authorizedSubject({
    audience: input.audience,
    category: "ojt",
    contextLabel: `${input.companyName} · ${label} request`,
    recordHref: "/student/requests",
    subjectId: input.requestId,
    subjectSlug: input.requestSlug,
    threadTitle: `${label} request`,
  });
};

export const inboxAccountCorrectionSubject = (input: {
  audience: InboxAudience | null;
  requestId: string;
  requestSlug: string;
}) =>
  authorizedSubject({
    audience: input.audience,
    category: "support",
    contextLabel: `Account correction · ${input.requestSlug}`,
    recordHref: "/student/requests",
    subjectId: input.requestId,
    subjectSlug: input.requestSlug,
    threadTitle: "Account correction",
  });

export const inboxCompanyComplaintSubject = (input: {
  audience: InboxAudience | null;
  complaintId: string;
  complaintSlug: string;
  subject: string;
}) =>
  authorizedSubject({
    audience: input.audience,
    category: "support",
    contextLabel: `Concern · ${input.subject}`,
    recordHref: `/student/concerns/${input.complaintSlug}`,
    subjectId: input.complaintId,
    subjectSlug: input.complaintSlug,
    threadTitle: "Concern follow-up",
  });

export const inboxAnnouncementSubject = (input: {
  announcementId: string;
  announcementSlug: string;
  audience: InboxAudience | null;
  authorName: string;
  title: string;
}) =>
  authorizedSubject({
    audience: input.audience,
    category: "support",
    contextLabel: `Announcement · ${input.authorName}`,
    recordHref: `/student/announcements/${encodeURIComponent(input.announcementSlug)}`,
    subjectId: input.announcementId,
    subjectSlug: input.announcementSlug,
    threadTitle: input.title,
  });
