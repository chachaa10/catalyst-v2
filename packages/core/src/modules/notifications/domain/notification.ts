/**
 * A notice is one email to one person about one event.
 * The template text lives in code. The row holds no body.
 */
export const notificationStatuses = ["queued", "sent", "failed"] as const;

export type NotificationStatus = (typeof notificationStatuses)[number];

export const notificationOutboxType = "notification.send";

/** The four admin notices from the notification design (N-ADM-01 to N-ADM-04). */
export const adminNoticeTemplates = {
  companySubmission: "admin_company_submission",
  dataRequest: "admin_data_request",
  expiryWarning: "admin_expiry_warning",
  membershipRequest: "admin_membership_request",
} as const;

export type AdminNoticeTemplate =
  (typeof adminNoticeTemplates)[keyof typeof adminNoticeTemplates];

const adminNoticeSubjects: Record<AdminNoticeTemplate, string> = {
  [adminNoticeTemplates.companySubmission]: "New company account: <company>",
  [adminNoticeTemplates.dataRequest]: "New data request: <studentId>",
  [adminNoticeTemplates.expiryWarning]:
    "Expiry warning: <company> <document> ends <date>",
  [adminNoticeTemplates.membershipRequest]:
    "New membership request: <employer> for <company>",
};

export const renderNoticeSubject = (
  template: string,
  variables: Record<string, string>
): string => {
  const shape = adminNoticeSubjects[template as AdminNoticeTemplate];
  if (!shape) {
    return "Portal notice";
  }
  let subject = shape;
  for (const [key, value] of Object.entries(variables)) {
    subject = subject.replaceAll(`<${key}>`, value);
  }
  return subject;
};

export interface NotificationRow {
  attempts: number;
  createdAt: string;
  error: string | null;
  id: string;
  readAt: string | null;
  recipientEmail: string;
  relatedId: string | null;
  relatedType: string | null;
  sentAt: string | null;
  status: NotificationStatus;
  subject: string;
  template: string;
  userId: string;
}

export interface AdminNoticeRecipient {
  email: string;
  userId: string;
}

export interface AdminNoticeInput {
  recipient: AdminNoticeRecipient;
  relatedId: string | null;
  relatedType: string | null;
  template: AdminNoticeTemplate;
  variables: Record<string, string>;
}

export interface NoticeOutboxPayload {
  recipientEmail: string;
  recipientUserId: string;
  relatedId: string | null;
  relatedType: string | null;
  template: string;
  variables: Record<string, string>;
}

/**
 * The outbox event for one notice.
 * The caller writes it in the same transaction as the state change.
 */
export const adminNoticeEvent = (input: AdminNoticeInput) => ({
  payload: {
    recipientEmail: input.recipient.email,
    recipientUserId: input.recipient.userId,
    relatedId: input.relatedId,
    relatedType: input.relatedType,
    template: input.template,
    variables: input.variables,
  } satisfies NoticeOutboxPayload,
  type: notificationOutboxType,
});

/** The retry schedule from the notification design. */
export const noticeRetryDelaysMinutes = [1, 5, 15] as const;

/** A bad address is not retried. The status is failed with this reason. */
export const badAddressReason = "bad address";

export const isNotificationStatus = (
  value: string
): value is NotificationStatus =>
  (notificationStatuses as readonly string[]).includes(value);
