import type {
  InboxAttachmentView as CoreInboxAttachmentView,
  InboxCategory,
  InboxContextView as CoreInboxContextView,
  InboxListView as CoreInboxListView,
  InboxMessageView as CoreInboxMessageView,
  InboxParticipantView as CoreInboxParticipantView,
  InboxThreadListItem,
  InboxThreadView as CoreInboxThreadView,
  InboxView,
  StudentNoticeCategoryKey,
  StudentNoticeItemView as CoreStudentNoticeItemView,
  StudentNoticeView,
} from "@catalyst-v2/core/notifications";

import type {
  ActionFailurePayload,
  InboxSendSuccessPayload,
} from "#lib/action-payload.ts";

export type InboxViewKey = InboxView;

export type InboxCategoryKey = InboxCategory | "all";

export interface InboxFilterInput {
  category: string | null;
  query: string | null;
  view: string | null;
}

export type InboxAttachmentData = CoreInboxAttachmentView & {
  href: string;
};

export type InboxMessageData = Omit<CoreInboxMessageView, "attachments"> & {
  attachments: InboxAttachmentData[];
};

export type InboxParticipantData = CoreInboxParticipantView;

export type InboxThreadData = Omit<
  CoreInboxThreadView,
  "messages" | "participants"
> & {
  messages: InboxMessageData[];
  participants: InboxParticipantData[];
};

export type InboxThreadItemData = InboxThreadListItem;

export type InboxListData = Omit<CoreInboxListView, "items" | "view"> & {
  items: InboxThreadItemData[];
  view: InboxViewKey;
};

export type InboxContextData = CoreInboxContextView;

export type InboxSendSuccess = InboxSendSuccessPayload;

export interface InboxStartSuccess {
  created: boolean;
  label: string;
  redirectTo: string;
  slug: string;
  text: string;
  title: string;
}

export interface InboxActionFailure extends ActionFailurePayload {
  draftBody?: string;
  draftNonce?: string;
}

export interface InboxThreadActionData extends InboxActionFailure {
  sent?: InboxSendSuccess;
}

export interface InboxPageActionData extends InboxActionFailure {
  started?: InboxStartSuccess;
}

export interface NoticeFiltersData {
  category: StudentNoticeCategoryKey | null;
  from: string;
  search: string;
  to: string;
  view: StudentNoticeView;
}

export type NoticeActionPayload = ActionFailurePayload;

export type NoticeReadSuccess = Pick<
  NoticeOpenSuccess,
  "changed" | "noticeTitle" | "text" | "title"
>;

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

export type StudentNoticeItemView = CoreStudentNoticeItemView;

export interface NoticeThreadActionData extends NoticeActionPayload {
  bulk?: NoticeBulkSuccess;
  marked?: NoticeReadSuccess;
  opened?: NoticeOpenSuccess;
}
