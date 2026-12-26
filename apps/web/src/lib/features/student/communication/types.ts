export type InboxViewKey = "all" | "unread" | "closed";

export type InboxCategoryKey = "all" | "applications" | "ojt" | "support";

export interface InboxFilterInput {
  category: string | null;
  query: string | null;
  view: string | null;
}

export interface InboxAttachmentData {
  fileName: string;
  href: string;
  id: string;
  mimeType: string;
  sizeBytes: number;
}

export interface InboxMessageData {
  attachments: InboxAttachmentData[];
  body: string;
  createdAt: string;
  id: string;
  isOwn: boolean;
  senderName: string;
  senderRole: string;
  senderId: string;
}

export interface InboxParticipantData {
  name: string;
  participantRole: string | null;
  role: string;
  userId: string;
}

export interface InboxThreadData {
  canAttach: boolean;
  canReply: boolean;
  closedReason: string | null;
  contextLabel: string;
  id: string;
  messages: InboxMessageData[];
  participants: InboxParticipantData[];
  recordHref: string | null;
  slug: string;
  status: string;
  subjectSlug: string | null;
  subjectType: string;
  title: string;
}

export interface InboxThreadItemData {
  category: "applications" | "ojt" | "support";
  contextLabel: string;
  id: string;
  lastMessageAt: string;
  lastMessagePreview: string;
  participantNames: string[];
  recordHref: string | null;
  slug: string;
  status: string;
  title: string;
  unreadCount: number;
}

export interface InboxListData {
  category: "applications" | "ojt" | "support" | null;
  items: InboxThreadItemData[];
  search: string;
  view: InboxViewKey;
}

export interface InboxContextData {
  contextLabel: string;
  existingThreadSlug: string | null;
  label: string;
  subjectSlug: string;
  subjectType: string;
}

export interface InboxSendSuccess {
  attachmentCount: number;
  createdAt: string;
  duplicate: boolean;
  messageId: string;
  text: string;
  title: string;
}

export interface InboxStartSuccess {
  created: boolean;
  label: string;
  redirectTo: string;
  slug: string;
  text: string;
  title: string;
}

export interface InboxActionFailure {
  draftBody?: string;
  draftNonce?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  intent?: string;
}

export interface InboxThreadActionData extends InboxActionFailure {
  sent?: InboxSendSuccess;
}

export interface InboxPageActionData extends InboxActionFailure {
  started?: InboxStartSuccess;
}

export interface NoticeFiltersData {
  category:
    | "account"
    | "applications"
    | "external-internship"
    | "placement"
    | "requirements"
    | "attendance"
    | "weekly-reports"
    | "completion"
    | "messages"
    | "announcements"
    | "support"
    | null;
  from: string;
  search: string;
  to: string;
  view: "all" | "unread";
}

export interface NoticeActionPayload {
  error?: string;
  fieldErrors?: Record<string, string>;
  intent?: string;
}

export interface NoticeReadSuccess {
  changed: boolean;
  text: string;
  title: string;
  noticeTitle: string;
}

export interface NoticeBulkSuccess {
  count: number;
  text: string;
  title: string;
}

export interface NoticeOpenSuccess {
  changed: boolean;
  href: string | null;
  noticeTitle: string;
  text: string;
  title: string;
}

export interface StudentNoticeItemView {
  body: string;
  categoryKey:
    | "account"
    | "applications"
    | "external-internship"
    | "placement"
    | "requirements"
    | "attendance"
    | "weekly-reports"
    | "completion"
    | "messages"
    | "announcements"
    | "support";
  categoryLabel: string;
  createdAt: string;
  id: string;
  isRead: boolean;
  notificationType: string;
  readAt: string | null;
  recordAvailable: boolean;
  recordHref: string | null;
  subjectSlug: string | null;
  subjectType: string | null;
  title: string;
}

export interface NoticeThreadActionData extends NoticeActionPayload {
  bulk?: NoticeBulkSuccess;
  marked?: NoticeReadSuccess;
  opened?: NoticeOpenSuccess;
}
