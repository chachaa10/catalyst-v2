export const notificationStatuses = ["queued", "sent", "failed"] as const;

export type NotificationStatus = (typeof notificationStatuses)[number];

export const notificationOutboxType = "notification.send";

export const adminNoticeTemplates = {
  companySubmission: "admin_company_submission",
  dataRequest: "admin_data_request",
  expiryWarning: "admin_expiry_warning",
  membershipRequest: "admin_membership_request",
  verificationAssigned: "admin_verification_assigned",
  verificationDecision: "admin_verification_decision",
  verificationNotice: "admin_verification_notice",
  verificationRelease: "admin_verification_release",
  verificationReminder: "admin_verification_reminder",
  verificationResubmission: "admin_verification_resubmission",
} as const;

export type AdminNoticeTemplate =
  (typeof adminNoticeTemplates)[keyof typeof adminNoticeTemplates];

export const studentNoticeTemplates = {
  applicationRejected: "student_application_rejected",
  applicationShortlisted: "student_application_shortlisted",
  applicationUnderReview: "student_application_under_review",
  clearanceCleared: "student_clearance_cleared",
  studentAnnouncement: "student_announcement",
  clearanceReturned: "student_clearance_returned",
  requirementReviewed: "student_requirement_reviewed",
  requirementReturned: "student_requirement_returned",
  requirementReceiptRecorded: "student_requirement_receipt_recorded",
  schoolRecordCorrection: "student_school_record_correction",
  moaCoverageConfirmed: "student_moa_coverage_confirmed",
  moaProposalReviewed: "student_moa_proposal_reviewed",
  placementHold: "student_placement_hold",
  placementHoldReleased: "student_placement_hold_released",
  overtimeDecision: "student_overtime_decision",
  pefSubmitted: "adviser_pef_submitted",
  pefUpdated: "student_pef_updated",
  completed: "student_ojt_completed",
  pefUnlocked: "student_pef_unlocked",
  creditReleased: "student_credit_released",
  interviewCancelled: "student_interview_cancelled",
  interviewChanged: "student_interview_changed",
  interviewInvited: "student_interview_invited",
  interviewReminder: "student_interview_reminder",
  interviewRescheduleAlternative: "student_interview_reschedule_alternative",
  interviewRescheduleApproved: "student_interview_reschedule_approved",
  interviewRescheduleDeclined: "student_interview_reschedule_declined",
  messageReceived: "student_message_received",
  narrativeSubmitted: "adviser_narrative_submitted",
  narrativeChecked: "student_narrative_checked",
  narrativeRecorded: "student_narrative_recorded",
  narrativeAccepted: "student_narrative_accepted",
  narrativeReturned: "student_narrative_returned",
  offerExpired: "student_offer_expired",
  offerExtensionDenied: "student_offer_extension_denied",
  offerExtended: "student_offer_extended",
  offerIssued: "student_offer_issued",
  offerReminder: "student_offer_reminder",
  offerWithdrawn: "student_offer_withdrawn",
  postingTakenDown: "student_posting_taken_down",
  verificationDecision: "student_verification_decision",
  verificationNotice: "student_verification_notice",
  verificationResubmission: "student_verification_resubmission",
  placementConfirmed: "student_placement_confirmed",
  externalHostNotice: "student_external_host_notice",
  vacancyNotice: "student_vacancy_notice",
  warRecorded: "student_war_recorded",
  warReturned: "student_war_returned",
} as const;

export type StudentNoticeTemplate =
  (typeof studentNoticeTemplates)[keyof typeof studentNoticeTemplates];

export const representativeNoticeTemplates = {
  interviewCancelled: "representative_interview_cancelled",
  interviewChanged: "representative_interview_changed",
  interviewReminder: "representative_interview_reminder",
  interviewRescheduleAlternative:
    "representative_interview_reschedule_alternative",
  interviewRescheduleApproved: "representative_interview_reschedule_approved",
  interviewRescheduleDeclined: "representative_interview_reschedule_declined",
  interviewRescheduleRequested: "representative_interview_reschedule_requested",
  interviewScheduled: "representative_interview_scheduled",
  messageReceived: "representative_message_received",
  creditMilestone: "representative_credit_milestone",
  placementConfirmed: "representative_placement_confirmed",
  unavailable: "representative_student_unavailable",
  offerOutcome: "representative_offer_outcome",
  postingCorrectionApproved: "representative_posting_correction_approved",
  postingCorrectionReturned: "representative_posting_correction_returned",
  postingTakedown: "representative_posting_takedown",
  postingDeadline: "representative_posting_deadline",
  verificationDecision: "representative_verification_decision",
  verificationNotice: "representative_verification_notice",
  verificationResubmission: "representative_verification_resubmission",
} as const;

export type RepresentativeNoticeTemplate =
  (typeof representativeNoticeTemplates)[keyof typeof representativeNoticeTemplates];

const notificationTypes = {
  admin_company_submission: "company_verification",
  admin_data_request: "correction_request",
  admin_expiry_warning: "deadline",
  admin_membership_request: "employer_claim",
  admin_verification_assigned: "company_verification",
  admin_verification_decision: "company_verification",
  admin_verification_notice: "company_verification",
  admin_verification_release: "company_verification",
  admin_verification_reminder: "company_verification",
  admin_verification_resubmission: "company_verification",
  representative_interview_cancelled: "application",
  representative_interview_changed: "application",
  representative_interview_reminder: "application",
  representative_interview_reschedule_alternative: "application",
  representative_interview_reschedule_approved: "application",
  representative_interview_reschedule_declined: "application",
  representative_interview_reschedule_requested: "application",
  representative_interview_scheduled: "application",
  representative_message_received: "new_message",
  representative_placement_confirmed: "application",
  representative_student_unavailable: "application",
  student_placement_confirmed: "deployment",
  representative_offer_outcome: "offer",
  representative_posting_correction_approved: "posting_review",
  representative_posting_correction_returned: "posting_review",
  representative_posting_takedown: "posting_review",
  representative_posting_deadline: "deadline",
  representative_verification_decision: "company_verification",
  representative_verification_notice: "company_verification",
  representative_verification_resubmission: "company_verification",
  student_announcement: "announcement",
  student_application_rejected: "application",
  student_application_shortlisted: "application",
  student_application_under_review: "application",
  student_clearance_cleared: "document_review",
  student_clearance_returned: "document_review",
  student_requirement_reviewed: "document_review",
  student_requirement_returned: "document_review",
  student_requirement_receipt_recorded: "document_review",
  student_school_record_correction: "correction_request",
  adviser_pef_submitted: "document_review",
  student_pef_updated: "completion",
  student_ojt_completed: "completion",
  student_pef_unlocked: "completion",
  representative_credit_milestone: "completion",
  student_credit_released: "completion",
  student_external_host_notice: "external_placement",
  student_moa_coverage_confirmed: "deployment",
  student_moa_proposal_reviewed: "deployment",
  student_overtime_decision: "weekly_report_review",
  student_placement_hold: "deployment",
  student_placement_hold_released: "deployment",
  student_interview_cancelled: "application",
  student_interview_changed: "application",
  student_interview_invited: "application",
  student_interview_reminder: "application",
  student_interview_reschedule_alternative: "application",
  student_interview_reschedule_approved: "application",
  student_interview_reschedule_declined: "application",
  student_message_received: "new_message",
  adviser_narrative_submitted: "document_review",
  student_narrative_checked: "document_review",
  student_narrative_recorded: "document_review",
  student_narrative_accepted: "document_review",
  student_narrative_returned: "document_review",
  student_offer_expired: "offer",
  student_offer_extension_denied: "offer",
  student_offer_extended: "offer",
  student_offer_issued: "offer",
  student_offer_reminder: "offer",
  student_offer_withdrawn: "offer",
  student_posting_taken_down: "posting_review",
  student_vacancy_notice: "application",
  student_verification_decision: "company_verification",
  student_verification_notice: "company_verification",
  student_verification_resubmission: "company_verification",
  student_war_recorded: "weekly_report_review",
  student_war_returned: "weekly_report_review",
} as const;

export type NotificationTypeKey =
  | (typeof notificationTypes)[keyof typeof notificationTypes]
  | "new_message";

const notificationTypeEntries: readonly (readonly [
  string,
  NotificationTypeKey,
])[] = Object.entries(notificationTypes);

export const notificationTypeForTemplate = (template: string) =>
  notificationTypeEntries.find(([key]) => key === template)?.[1] ??
  "new_message";

export const messageNoticeTemplates = [
  studentNoticeTemplates.messageReceived,
  representativeNoticeTemplates.messageReceived,
] as const;

export const isMessageNoticeTemplate = (template: string) =>
  messageNoticeTemplates.some((value) => value === template);

export const messageEmailSettingKey = "notifications.message_email_enabled";

export type MessageEmailSettingValue = boolean | string | null;

export const messageEmailEnabledFromSetting = (
  value: MessageEmailSettingValue
) => {
  if (value === false) {
    return false;
  }

  if (value === true || value === null) {
    return true;
  }

  const normalized = value.trim().toLowerCase();

  return (
    normalized !== "false" &&
    normalized !== "0" &&
    normalized !== "off" &&
    normalized !== "disabled"
  );
};

const studentNoticeSubjects: Record<StudentNoticeTemplate, string> = {
  [studentNoticeTemplates.applicationRejected]:
    "Update on your application: <role> at <company>",
  [studentNoticeTemplates.applicationShortlisted]:
    "You are shortlisted: <role> at <company>",
  [studentNoticeTemplates.applicationUnderReview]:
    "Your application is under review: <role> at <company>",
  [studentNoticeTemplates.clearanceCleared]: "You are cleared to start OJT",
  [studentNoticeTemplates.studentAnnouncement]:
    "New notice for <sectionCode>: <title>",
  [studentNoticeTemplates.clearanceReturned]:
    "Your initial folder needs a correction",
  [studentNoticeTemplates.requirementReviewed]:
    "Requirement reviewed: <requirementName>",
  [studentNoticeTemplates.requirementReturned]:
    "Requirement needs a correction: <requirementName>",
  [studentNoticeTemplates.requirementReceiptRecorded]:
    "Physical receipt recorded: <requirementName>",
  [studentNoticeTemplates.schoolRecordCorrection]:
    "Your school record was corrected",
  [studentNoticeTemplates.moaCoverageConfirmed]:
    "Your MOA coverage is confirmed",
  [studentNoticeTemplates.moaProposalReviewed]:
    "Your MOA proposal was <status>",
  [studentNoticeTemplates.placementHold]: "Your placement has a formal hold",
  [studentNoticeTemplates.placementHoldReleased]:
    "Your placement hold was released",
  [studentNoticeTemplates.overtimeDecision]:
    "Your overtime letter was <decision>",
  [studentNoticeTemplates.pefSubmitted]: "PEF scan ready for review",
  [studentNoticeTemplates.pefUpdated]:
    "Your Performance Evaluation Form was updated",
  [studentNoticeTemplates.completed]: "Your Adviser confirmed OJT completion",
  [studentNoticeTemplates.pefUnlocked]:
    "Your Performance Evaluation Form is available",
  [studentNoticeTemplates.creditReleased]:
    "Your verified hours were released for credit",
  [studentNoticeTemplates.interviewCancelled]: "An interview was cancelled",
  [studentNoticeTemplates.interviewChanged]:
    "Interview time changed: <role> at <company>",
  [studentNoticeTemplates.interviewInvited]:
    "Interview invitation: <role> at <company>",
  [studentNoticeTemplates.interviewReminder]:
    "Interview reminder: <role> at <company>",
  [studentNoticeTemplates.interviewRescheduleAlternative]:
    "Interview alternative proposed: <role> at <company>",
  [studentNoticeTemplates.interviewRescheduleApproved]:
    "Interview reschedule approved: <role> at <company>",
  [studentNoticeTemplates.interviewRescheduleDeclined]:
    "Interview reschedule declined: <role> at <company>",
  [studentNoticeTemplates.messageReceived]: "New message in Catalyst",
  [studentNoticeTemplates.narrativeSubmitted]: "Narrative ready for review",
  [studentNoticeTemplates.narrativeChecked]: "Narrative pre-check approved",
  [studentNoticeTemplates.narrativeRecorded]: "Softbound Narrative received",
  [studentNoticeTemplates.narrativeAccepted]:
    "Your Narrative Report was accepted",
  [studentNoticeTemplates.narrativeReturned]:
    "Your Narrative Report needs a correction",
  [studentNoticeTemplates.offerExpired]: "Your offer expired",
  [studentNoticeTemplates.offerExtensionDenied]:
    "Extension request declined: <role>",
  [studentNoticeTemplates.offerExtended]: "Offer deadline extended: <role>",
  [studentNoticeTemplates.offerIssued]: "Internship offer: <role> at <company>",
  [studentNoticeTemplates.offerReminder]:
    "Offer deadline approaching: <role> at <company>",
  [studentNoticeTemplates.offerWithdrawn]:
    "Offer withdrawn: <role> at <company>",
  [studentNoticeTemplates.postingTakenDown]:
    "An internship posting is no longer available",
  [studentNoticeTemplates.verificationDecision]:
    "Verification decision: <title>",
  [studentNoticeTemplates.verificationNotice]: "<title>",
  [studentNoticeTemplates.verificationResubmission]:
    "Verification request resubmitted: <title>",
  [studentNoticeTemplates.placementConfirmed]: "Placement confirmed",
  [studentNoticeTemplates.externalHostNotice]: "<title>",
  [studentNoticeTemplates.vacancyNotice]: "<title>",
  [studentNoticeTemplates.warRecorded]: "Your WAR for week <week> was recorded",
  [studentNoticeTemplates.warReturned]:
    "Your WAR for week <week> needs a correction",
};

const studentNoticeBodies: Record<StudentNoticeTemplate, string> = {
  [studentNoticeTemplates.applicationRejected]:
    "Your application for <role> at <company> was not selected. Open Catalyst to read the reason and your attempt history.",
  [studentNoticeTemplates.applicationShortlisted]:
    "Your application for <role> at <company> was shortlisted. Open Catalyst to review your application.",
  [studentNoticeTemplates.applicationUnderReview]:
    "Your application for <role> at <company> is under review. Open Catalyst to review your application.",
  [studentNoticeTemplates.clearanceCleared]:
    "Your initial folder is cleared. The OJT office opens your placement. Open Catalyst to read the placement record before you start.",
  [studentNoticeTemplates.clearanceReturned]:
    "Your initial folder needs a correction. Open Catalyst, read the reason, and submit the full corrected set.",
  [studentNoticeTemplates.requirementReviewed]:
    "Your <requirementName> review is complete with status: <status>. Open Catalyst to review your requirements.",
  [studentNoticeTemplates.requirementReturned]:
    "Your <requirementName> needs a correction. Reason: <reason>. Open Catalyst to correct and resubmit it.",
  [studentNoticeTemplates.requirementReceiptRecorded]:
    "Your adviser recorded physical receipt for <requirementName> with status: <status>. Open Catalyst to review your requirements.",
  [studentNoticeTemplates.schoolRecordCorrection]:
    "The school corrected fields in your student record: <fields>. Source: <source>. Reason: <reason>. Open Catalyst to review your account.",
  [studentNoticeTemplates.moaCoverageConfirmed]:
    "Your adviser confirmed notarized MOA coverage from <coveredFrom> to <coveredUntil>. Open Catalyst to read your placement record.",
  [studentNoticeTemplates.moaProposalReviewed]:
    "Your <kind> MOA proposal was <status>. Reason: <reason>. Open Catalyst to review your placement record.",
  [studentNoticeTemplates.placementHold]:
    "A formal hold covers <startsOn> to <endsOn>. Reason: <reason>. Open Catalyst to review your placement record.",
  [studentNoticeTemplates.placementHoldReleased]:
    "The formal placement hold from <startsOn> to <endsOn> was released. Reason: <reason> Open Catalyst to review your placement record.",
  [studentNoticeTemplates.overtimeDecision]:
    "Your overtime letter for <coveredFrom> to <coveredUntil> was <decision>. Reason: <reason>. Open Catalyst to review your work summary.",
  [studentNoticeTemplates.pefSubmitted]:
    "Open the placement in Catalyst to review the submitted evaluation.",
  [studentNoticeTemplates.pefUpdated]:
    "Open your evaluation in Catalyst to see the latest status and next steps.",
  [studentNoticeTemplates.completed]:
    "Your internship is complete. Open your OJT records in Catalyst for the official date and read-only history.",
  [studentNoticeTemplates.pefUnlocked]:
    "Open Templates in Catalyst. Print the form and ask your OJT Adviser to sign it before taking it to your company.",
  [studentNoticeTemplates.creditReleased]:
    "Your mandatory initial requirements are complete. Eligible verified time is now counted once toward official credit. Open Catalyst to read the record.",
  [studentNoticeTemplates.interviewCancelled]:
    "An upcoming interview for <role> at <company> was cancelled. Open Catalyst to review your application.",
  [studentNoticeTemplates.interviewChanged]:
    "Your interview for <role> at <company> moved to <scheduledAt>. Open Catalyst to review the updated invitation and respond again.",
  [studentNoticeTemplates.interviewInvited]:
    "You are invited to an interview for <role> at <company> on <scheduledAt>. Open Catalyst to review the details and respond.",
  [studentNoticeTemplates.interviewReminder]:
    "Your interview for <role> at <company> is scheduled for <scheduledAt>. Open Catalyst to review your application.",
  [studentNoticeTemplates.interviewRescheduleAlternative]:
    "An alternative interview time for <role> at <company> was proposed for <alternativeScheduledAt>. Open Catalyst to accept or decline it. The original time remains until you accept.",
  [studentNoticeTemplates.interviewRescheduleApproved]:
    "Your interview for <role> at <company> was rescheduled to <scheduledAt>. Open Catalyst to review the updated invitation and respond again.",
  [studentNoticeTemplates.interviewRescheduleDeclined]:
    "Your interview reschedule request for <role> at <company> was declined. Open Catalyst to review the reason. The original time remains.",
  [studentNoticeTemplates.messageReceived]:
    "You have a new message in an authorized conversation. Open Catalyst to read it.",
  [studentNoticeTemplates.narrativeSubmitted]:
    "A student submitted a Narrative PDF. Open the assigned placement to review it.",
  [studentNoticeTemplates.narrativeChecked]:
    "Your digital pre-check passed. Deliver the final softbound Narrative to your Adviser.",
  [studentNoticeTemplates.narrativeRecorded]:
    "Your Adviser recorded delivery of your softbound Narrative. Approval is pending.",
  [studentNoticeTemplates.narrativeAccepted]:
    "Your Adviser approved your final softbound Narrative. Placement completion is separate.",
  [studentNoticeTemplates.narrativeReturned]:
    "Your Narrative Report needs a correction. Open Catalyst, read the reason, and submit the corrected report.",
  [studentNoticeTemplates.offerExpired]:
    "Your offer passed its answer deadline. Open Catalyst to read the application state.",
  [studentNoticeTemplates.offerExtensionDenied]:
    "The company declined the extension request for <role> at <company>. The response deadline remains <responseDeadline>. Open Catalyst to review the offer.",
  [studentNoticeTemplates.offerExtended]:
    "The company approved a new response deadline of <responseDeadline> for <role> at <company>. Open Catalyst to review the offer.",
  [studentNoticeTemplates.offerIssued]:
    "You received an internship offer for <role> at <company>. The response deadline is <responseDeadline>. Open Catalyst to review the issued terms and letter.",
  [studentNoticeTemplates.offerReminder]:
    "Your offer for <role> at <company> expires at <responseDeadline>. Open Catalyst to respond or request more time in the application conversation.",
  [studentNoticeTemplates.offerWithdrawn]:
    "The company withdrew the offer for <role> at <company>. Reason: <reason>. Open Catalyst to review the application.",
  [studentNoticeTemplates.postingTakenDown]:
    "An internship posting you applied to is no longer available. Open Catalyst to review your application.",
  [studentNoticeTemplates.studentAnnouncement]:
    "Your section has a new notice: <title>. Open Catalyst to read it.",
  [studentNoticeTemplates.verificationDecision]: "<body>",
  [studentNoticeTemplates.verificationNotice]: "<body>",
  [studentNoticeTemplates.verificationResubmission]: "<body>",
  [studentNoticeTemplates.placementConfirmed]:
    "Your placement at <company> is pending requirements. Wait for clearance before starting. Open My placement in Catalyst.",
  [studentNoticeTemplates.externalHostNotice]: "<body>",
  [studentNoticeTemplates.vacancyNotice]: "<body>",
  [studentNoticeTemplates.warRecorded]:
    "Your signed weekly report for week <week> is recorded. The recorded hours count toward the program target.",
  [studentNoticeTemplates.warReturned]:
    "Your signed weekly report for week <week> needs a correction. Open Catalyst, read the reason, and upload a newly signed report.",
};

const representativeNoticeSubjects: Record<
  RepresentativeNoticeTemplate,
  string
> = {
  [representativeNoticeTemplates.interviewCancelled]:
    "Interview cancelled: <role>",
  [representativeNoticeTemplates.interviewChanged]:
    "Interview time changed: <role>",
  [representativeNoticeTemplates.interviewReminder]:
    "Interview reminder: <role> at <company>",
  [representativeNoticeTemplates.interviewRescheduleAlternative]:
    "Interview alternative proposed: <role> at <company>",
  [representativeNoticeTemplates.interviewRescheduleApproved]:
    "Interview reschedule approved: <role> at <company>",
  [representativeNoticeTemplates.interviewRescheduleDeclined]:
    "Interview reschedule declined: <role> at <company>",
  [representativeNoticeTemplates.interviewRescheduleRequested]:
    "Reschedule requested: <role> at <company>",
  [representativeNoticeTemplates.interviewScheduled]:
    "Interview scheduled: <role> at <company>",
  [representativeNoticeTemplates.messageReceived]: "New message in Catalyst",
  [representativeNoticeTemplates.creditMilestone]:
    "Internship milestone reached",
  [representativeNoticeTemplates.placementConfirmed]: "Offer accepted",
  [representativeNoticeTemplates.unavailable]: "Application closed",
  [representativeNoticeTemplates.offerOutcome]:
    "Offer <outcome>: <studentName> for <role>",
  [representativeNoticeTemplates.postingCorrectionApproved]:
    "Posting approved for republication: <role>",
  [representativeNoticeTemplates.postingCorrectionReturned]:
    "Posting correction returned: <role>",
  [representativeNoticeTemplates.postingTakedown]: "Posting taken down: <role>",
  [representativeNoticeTemplates.postingDeadline]: "<title>",
  [representativeNoticeTemplates.verificationDecision]:
    "Verification decision: <title>",
  [representativeNoticeTemplates.verificationNotice]: "<title>",
  [representativeNoticeTemplates.verificationResubmission]:
    "Verification request resubmitted: <title>",
};

const representativeNoticeBodies: Record<RepresentativeNoticeTemplate, string> =
  {
    [representativeNoticeTemplates.interviewCancelled]:
      "An upcoming interview for <role> was cancelled. Open Catalyst to review the application.",
    [representativeNoticeTemplates.interviewChanged]:
      "An interview for <role> moved to <scheduledAt>. Open Catalyst to review the updated schedule.",
    [representativeNoticeTemplates.interviewReminder]:
      "An interview for <role> at <company> is scheduled for <scheduledAt>. Open Catalyst to review the application.",
    [representativeNoticeTemplates.interviewRescheduleAlternative]:
      "An alternative interview time for <role> at <company> was proposed for <alternativeScheduledAt>. Open Catalyst to review the application.",
    [representativeNoticeTemplates.interviewRescheduleApproved]:
      "The interview reschedule for <role> at <company> was approved. The interview is now at <scheduledAt>. Open Catalyst to review the application.",
    [representativeNoticeTemplates.interviewRescheduleDeclined]:
      "The interview reschedule for <role> at <company> was declined. Reason: <reason>. The original time remains.",
    [representativeNoticeTemplates.interviewRescheduleRequested]:
      "The student requested another interview time for <role> at <company>. Reason: <reason>. Open Catalyst to approve, propose another time or decline.",
    [representativeNoticeTemplates.interviewScheduled]:
      "An interview for <role> at <company> is scheduled for <scheduledAt>. Open Catalyst to review the application.",
    [representativeNoticeTemplates.messageReceived]:
      "You have a new message in an authorized conversation. Open Catalyst to read it.",
    [representativeNoticeTemplates.creditMilestone]:
      "<student> reached <hours> official hours. <instructions>",
    [representativeNoticeTemplates.placementConfirmed]:
      "<student> accepted the offer for <role> at <location>. School clearance is pending.",
    [representativeNoticeTemplates.unavailable]:
      "This student is no longer available for this internship.",
    [representativeNoticeTemplates.offerOutcome]:
      "The offer for <studentName> for <role> is now <outcome>. Response deadline: <responseDeadline>. Open Catalyst to review the offer history.",
    [representativeNoticeTemplates.postingCorrectionApproved]:
      "The Company Auditor approved your corrected posting <role>. Open Catalyst to republish the posting.",
    [representativeNoticeTemplates.postingCorrectionReturned]:
      "The Company Auditor returned your corrected posting <role>. <note> Open Catalyst to correct it and request review again.",
    [representativeNoticeTemplates.postingDeadline]: "<body>",
    [representativeNoticeTemplates.postingTakedown]:
      "The Company Auditor took down <role>. Category: <category>. Explanation: <explanation>. Next step: Correct the posting and request Auditor review before republication.",
    [representativeNoticeTemplates.verificationDecision]: "<body>",
    [representativeNoticeTemplates.verificationNotice]: "<body>",
    [representativeNoticeTemplates.verificationResubmission]: "<body>",
  };

const adminNoticeBodies: Record<AdminNoticeTemplate, string> = {
  [adminNoticeTemplates.companySubmission]:
    "<company> sent a company registration. Open the review queue to read the evidence.",
  [adminNoticeTemplates.dataRequest]:
    "<studentId> sent a data request. Open Output to read and decide it.",
  [adminNoticeTemplates.expiryWarning]:
    "<company> holds a <document> that ends on <date>. Ask for the new file before the end date.",
  [adminNoticeTemplates.membershipRequest]:
    "<employer> asks to join <company>. The Company Auditor reviews this request.",
  [adminNoticeTemplates.verificationAssigned]: "<body>",
  [adminNoticeTemplates.verificationDecision]: "<body>",
  [adminNoticeTemplates.verificationNotice]: "<body>",
  [adminNoticeTemplates.verificationRelease]: "<body>",
  [adminNoticeTemplates.verificationReminder]: "<body>",
  [adminNoticeTemplates.verificationResubmission]: "<body>",
};

const noticeBodies = {
  ...studentNoticeBodies,
  ...representativeNoticeBodies,
  ...adminNoticeBodies,
} satisfies Record<string, string>;

const adminNoticeSubjects: Record<AdminNoticeTemplate, string> = {
  [adminNoticeTemplates.companySubmission]: "New company account: <company>",
  [adminNoticeTemplates.dataRequest]: "New data request: <studentId>",
  [adminNoticeTemplates.expiryWarning]:
    "Expiry warning: <company> <document> ends <date>",
  [adminNoticeTemplates.membershipRequest]:
    "New membership request: <employer> for <company>",
  [adminNoticeTemplates.verificationAssigned]:
    "Verification review assigned: <title>",
  [adminNoticeTemplates.verificationDecision]:
    "Verification decision recorded: <title>",
  [adminNoticeTemplates.verificationNotice]: "<title>",
  [adminNoticeTemplates.verificationRelease]:
    "Verification request released: <title>",
  [adminNoticeTemplates.verificationReminder]:
    "Verification review reminder: <title>",
  [adminNoticeTemplates.verificationResubmission]:
    "Verification request resubmitted: <title>",
};

const noticeSubjects = {
  ...adminNoticeSubjects,
  ...studentNoticeSubjects,
  ...representativeNoticeSubjects,
} satisfies Record<string, string>;

const fill = (templateText: string, variables: Record<string, string>) => {
  let text = templateText;

  for (const [key, value] of Object.entries(variables)) {
    text = text.replaceAll(`<${key}>`, value);
  }

  return text;
};

const renderFrom = (
  templates: Record<string, string>,
  template: string,
  variables: Record<string, string>,
  fallback: string
) => {
  const text = templates[template];

  return text === undefined || text.length === 0
    ? fallback
    : fill(text, variables);
};

export const renderNoticeSubject = (
  template: string,
  variables: Record<string, string>
) => renderFrom(noticeSubjects, template, variables, "Portal notice");

export const renderNoticeBody = (
  template: string,
  variables: Record<string, string>
) =>
  renderFrom(
    noticeBodies,
    template,
    variables,
    "Open Catalyst to read the notice."
  );

export const noticeContentOf = (input: {
  template: string;
  variables: Record<string, string>;
}) => ({
  body: renderNoticeBody(input.template, input.variables),
  notificationType: notificationTypeForTemplate(input.template),
  title: renderNoticeSubject(input.template, input.variables),
});

export interface NotificationRow {
  attempts: number;

  body: string;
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

export interface StudentNoticeInput {
  dedupeKey?: string;
  recipient: AdminNoticeRecipient;
  relatedId: string | null;
  relatedType: string | null;
  template: StudentNoticeTemplate;
  variables: Record<string, string>;
}

export interface AdminNoticeInput {
  dedupeKey?: string;
  recipient: AdminNoticeRecipient;
  relatedId: string | null;
  relatedType: string | null;
  template: AdminNoticeTemplate;
  variables: Record<string, string>;
}

export interface RepresentativeNoticeInput {
  dedupeKey?: string;
  recipient: AdminNoticeRecipient;
  relatedId: string | null;
  relatedType: string | null;
  template: RepresentativeNoticeTemplate;
  variables: Record<string, string>;
}

export interface NoticeOutboxPayload {
  dedupeKey?: string;
  recipientEmail: string;
  recipientUserId: string;
  relatedId: string | null;
  relatedType: string | null;
  template: string;
  variables: Record<string, string>;
}

const noticeOutboxPayload = (input: {
  dedupeKey?: string | undefined;
  recipient: { email: string; userId: string };
  relatedId: string | null;
  relatedType: string | null;
  template: string;
  variables: Record<string, string>;
}) => {
  const payload: NoticeOutboxPayload = {
    recipientEmail: input.recipient.email,
    recipientUserId: input.recipient.userId,
    relatedId: input.relatedId,
    relatedType: input.relatedType,
    template: input.template,
    variables: input.variables,
  };

  if (input.dedupeKey !== undefined) {
    payload.dedupeKey = input.dedupeKey;
  }

  return payload;
};

export const adminNoticeEvent = (input: AdminNoticeInput) => ({
  payload: noticeOutboxPayload(input),
  type: notificationOutboxType,
});

export const studentNoticeEvent = (input: StudentNoticeInput) => ({
  payload: noticeOutboxPayload(input),
  type: notificationOutboxType,
});

export const representativeNoticeEvent = (
  input: RepresentativeNoticeInput
) => ({
  payload: noticeOutboxPayload(input),
  type: notificationOutboxType,
});

export const noticeRetryDelaysMinutes = [1, 5, 15] as const;

export const noticeLeaseDurationMs = 5 * 60_000;

export const noticeLeaseExpiresAt = (now: Date) =>
  new Date(now.getTime() + noticeLeaseDurationMs);

export const noticeMaxAttempts = 5;

export const noticeRetryDelayMinutesFor = (attempt: number) => {
  const index = Math.min(
    Math.max(attempt - 1, 0),
    noticeRetryDelaysMinutes.length - 1
  );

  return noticeRetryDelaysMinutes[index] ?? 15;
};

export const noticeRetryAt = (input: { attempt: number; now: Date }) =>
  new Date(
    input.now.getTime() + noticeRetryDelayMinutesFor(input.attempt) * 60_000
  );

export const badAddressReason = "bad address";

export const notificationAddressPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export const isNotificationStatus = (
  value: string
): value is NotificationStatus =>
  notificationStatuses.some((status) => status === value);

export const notificationStatusForJob = (jobStatus: string) => {
  if (jobStatus === "completed") {
    return "sent";
  }

  if (jobStatus === "failed") {
    return "failed";
  }

  return "queued";
};

export const canRetryNotice = (status: NotificationStatus) =>
  status === "failed";

export const selectNoticePage = (
  rows: readonly NotificationRow[],
  input: { limit?: number; status?: NotificationStatus | null }
) => {
  const filtered =
    input.status === null || input.status === undefined
      ? rows
      : rows.filter((row) => row.status === input.status);

  return filtered.slice(0, Math.min(Math.max(input.limit ?? 50, 1), 200));
};
