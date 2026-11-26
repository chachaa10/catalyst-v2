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

/**
 * The student notices for a decision on an OJT record.
 * The subject names the record and the week. It never holds the reason, a file,
 * or an ID number. The reason stays in the variables for the in-app notice.
 */
export const studentNoticeTemplates = {
  clearanceCleared: "student_clearance_cleared",
  studentAnnouncement: "student_announcement",
  clearanceReturned: "student_clearance_returned",
  narrativeAccepted: "student_narrative_accepted",
  narrativeReturned: "student_narrative_returned",
  offerExpired: "student_offer_expired",
  warRecorded: "student_war_recorded",
  warReturned: "student_war_returned",
} as const;

export type StudentNoticeTemplate =
  (typeof studentNoticeTemplates)[keyof typeof studentNoticeTemplates];

const studentNoticeSubjects: Record<StudentNoticeTemplate, string> = {
  [studentNoticeTemplates.clearanceCleared]: "You are cleared to start OJT",
  [studentNoticeTemplates.studentAnnouncement]:
    "New notice for <sectionCode>: <title>",
  [studentNoticeTemplates.clearanceReturned]:
    "Your initial folder needs a correction",
  [studentNoticeTemplates.narrativeAccepted]:
    "Your Narrative Report was accepted",
  [studentNoticeTemplates.narrativeReturned]:
    "Your Narrative Report needs a correction",
  [studentNoticeTemplates.offerExpired]: "Your offer expired",
  [studentNoticeTemplates.warRecorded]: "Your WAR for week <week> was recorded",
  [studentNoticeTemplates.warReturned]:
    "Your WAR for week <week> needs a correction",
};

const adminNoticeSubjects: Record<AdminNoticeTemplate, string> = {
  [adminNoticeTemplates.companySubmission]: "New company account: <company>",
  [adminNoticeTemplates.dataRequest]: "New data request: <studentId>",
  [adminNoticeTemplates.expiryWarning]:
    "Expiry warning: <company> <document> ends <date>",
  [adminNoticeTemplates.membershipRequest]:
    "New membership request: <employer> for <company>",
};

const subjectShapes: Record<string, string> = {
  ...adminNoticeSubjects,
  ...studentNoticeSubjects,
};

export const renderNoticeSubject = (
  template: string,
  variables: Record<string, string>
): string => {
  const shape = subjectShapes[template];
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

/** One student notice. The recipient is the student account of the record. */
export interface StudentNoticeInput {
  recipient: AdminNoticeRecipient;
  relatedId: string | null;
  relatedType: string | null;
  template: StudentNoticeTemplate;
  variables: Record<string, string>;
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

/** The outbox event for one student notice. */
export const studentNoticeEvent = (input: StudentNoticeInput) => ({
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
