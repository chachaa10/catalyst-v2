import { isApplicationError } from "@catalyst-v2/core/applications";
import type {
  ApplicationConflictError,
  ApplicationConflictReason,
  ApplicationDatabaseReason,
  ApplicationError,
  ApplicationForbiddenReason,
  ApplicationNotFoundReason,
  ApplicationValidationReason,
} from "@catalyst-v2/core/applications";
import { isNotificationError } from "@catalyst-v2/core/notifications";
import type {
  NotificationConflictReason,
  NotificationDatabaseReason,
  NotificationError,
  NotificationForbiddenReason,
  NotificationNotFoundReason,
  NotificationUnavailableError,
  NotificationValidationReason,
} from "@catalyst-v2/core/notifications";

import type { FailureCode } from "./error-message.server.js";

export interface ModuleFailure {
  readonly code: FailureCode;
  readonly fieldErrors?: Record<string, string>;
  readonly logCause?: unknown;
  readonly message: string;
}

const unreachable = (value: never) => value;

const validationFailure = (copy: {
  readonly field?: string;
  readonly message: string;
}) => {
  if (copy.field === undefined) {
    const failure: ModuleFailure = {
      code: "VALIDATION",
      message: copy.message,
    };

    return failure;
  }

  const failure: ModuleFailure = {
    code: "VALIDATION",
    fieldErrors: { [copy.field]: copy.message },
    message: copy.message,
  };

  return failure;
};

const applicationValidationCopy: Record<
  ApplicationValidationReason,
  { readonly field?: string; readonly message: string }
> = {
  consent_required: {
    field: "consent",
    message:
      "I agree that the company may read my resume and endorsement letter.",
  },
  cover_note_too_long: {
    field: "coverNote",
    message: "Keep the message to 1000 characters or fewer.",
  },
  cutoff_time_invalid: {
    field: "now",
    message: "Enter a valid cutoff time.",
  },
  document_not_owned: {
    message: "Each file must belong to the student.",
  },
  documents_required: {
    message: "Attach the resume and the adviser-signed endorsement letter.",
  },
  employer_account_invalid: {
    message: "The employer account is invalid.",
  },
  endorsement_document_missing: {
    field: "endorsementDocumentId",
    message: "Choose an endorsement letter from your library.",
  },
  endorsement_too_large: {
    field: "file",
    message: "The file is larger than 10 MB.",
  },
  interview_time_invalid: {
    field: "scheduledAt",
    message: "Enter the interview time.",
  },
  offer_acceptance_acknowledgment_required: {
    field: "acknowledged",
    message:
      "Acknowledge the effects on your other applications, offers and external requests before accepting.",
  },
  offer_compare_limit: {
    field: "offerIds",
    message: "Choose up to 3 offers to compare.",
  },
  offer_compare_unavailable: {
    field: "offerIds",
    message: "One of the selected offers is not available to compare.",
  },
  offer_deadline_future_required: {
    field: "responseDeadline",
    message: "Enter a response deadline in the future.",
  },
  reason_too_long: {
    field: "reason",
    message: "Keep the reason to 500 characters or fewer.",
  },
  reason_too_short: {
    field: "reason",
    message: "Write a reason with 5 characters or more.",
  },
  resume_document_missing: {
    field: "resumeDocumentId",
    message: "Choose a résumé from your library.",
  },
  resume_too_large: {
    field: "file",
    message: "The résumé is larger than 5 MB.",
  },
  review_status_invalid: {
    field: "status",
    message: "Choose a review state.",
  },
  sharing_acknowledgment_required: {
    field: "sharingAcknowledged",
    message:
      "I agree to share my resume, endorsement letter and application details with this employer for this application.",
  },
  student_record_missing: {
    message: "The student record is missing.",
  },
  upload_file_empty: {
    field: "file",
    message: "The file is empty.",
  },
  upload_file_name_missing: {
    field: "file",
    message: "The upload does not hold a file name.",
  },
};

const applicationNotFoundCopy: Record<ApplicationNotFoundReason, string> = {
  application: "Application not found.",
  document: "Document not found.",
  offer: "Offer not found.",
  posting: "Posting not found.",
  student_account: "Student account not found.",
  student_profile: "Student profile not found.",
  student_record_scope: "This record belongs to the student account.",
};

const applicationForbiddenCopy: Record<ApplicationForbiddenReason, string> = {
  action_not_allowed: "You do not have permission for this action.",
  admin_sweep_only: "The offer sweep belongs to the Admin job.",
  student_account_only: "This page belongs to the student account.",
};

const applicationConflictCopy: Record<
  Exclude<ApplicationConflictReason, "posting_year_level_too_low">,
  string
> = {
  application_already_open:
    "You already have an ongoing application for this posting.",
  application_deadline_passed: "The application deadline passed.",
  application_interview_transition_invalid:
    "The application does not take an interview.",
  application_no_longer_open: "The application is no longer open.",
  application_not_active: "The application is no longer active.",
  application_not_withdrawable: "The application does not withdraw.",
  application_offer_already_open: "The application holds an open offer.",
  application_offer_transition_invalid:
    "The application does not take an offer.",
  application_review_transition_invalid:
    "The application does not move to that state.",
  application_shortlist_transition_invalid:
    "The application does not return to shortlist.",
  company_suspended: "The school suspended recruitment for this company.",
  company_unavailable: "The company is no longer available.",
  company_unverified: "The company is not verified for recruitment.",
  enrollment_required: "You must be enrolled in the active term.",
  file_not_ready_for_download: "The file is not ready for download.",
  file_not_ready_for_sharing: "The file is not ready for sharing.",
  interview_attendance_already_confirmed:
    "You already confirmed attendance for this interview.",
  interview_not_scheduled: "No interview is scheduled for this application.",
  interview_reschedule_already_requested:
    "A reschedule request is already waiting for the employer.",
  offer_already_answered: "The offer was already answered.",
  offer_expired: "The offer expired.",
  offer_no_longer_open: "The offer is no longer open.",
  offer_not_open: "The offer is not open.",
  ongoing_placement_exists: "You already hold an ongoing placement.",
  posting_archived: "The posting is no longer open.",
  posting_no_free_slot: "The posting holds no free slot.",
  posting_not_open: "The posting is not open.",
  posting_program_mismatch: "This posting is for another program.",
  program_required_hours_missing: "The program has no required hours target.",
  reapply_not_allowed:
    "This posting does not accept new applications after a rejected or withdrawn attempt.",
};

const applicationDatabaseCopy: Record<ApplicationDatabaseReason, string> = {
  answer_offer: "Could not answer the offer.",
  authorize: "Could not check permissions.",
  compare_offers: "Could not compare the offers.",
  confirm_interview: "Could not confirm the interview.",
  expire_offers: "Could not expire the offers.",
  load_application_form: "Could not load the application form.",
  read_account_key: "Could not read your account key.",
  read_application: "Could not read the application.",
  read_applications: "Could not read the applications.",
  read_document: "Could not read the document.",
  read_offer: "Could not read the offer.",
  read_your_applications: "Could not read your applications.",
  read_your_documents: "Could not read your documents.",
  read_your_offers: "Could not read your offers.",
  record_interview: "Could not record the interview.",
  record_uploaded_file: "Could not record the uploaded file.",
  request_interview_time: "Could not request a new interview time.",
  save_review: "Could not save the review.",
  send_offer: "Could not send the offer.",
  submit_application: "Could not submit the application.",
  withdraw_application: "Could not withdraw the application.",
  withdraw_offer: "Could not withdraw the offer.",
};

const applicationConflictFailure = (error: ApplicationConflictError) => {
  if (error.reason === "posting_year_level_too_low") {
    const failure: ModuleFailure = {
      code: "CONFLICT",
      message: `This posting needs year level ${error.requiredYearLevel ?? 1} or higher.`,
    };

    return failure;
  }

  const failure: ModuleFailure = {
    code: "CONFLICT",
    message: applicationConflictCopy[error.reason],
  };

  return failure;
};

const mapApplicationFailure = (error: ApplicationError) => {
  switch (error._tag) {
    case "ApplicationValidationError": {
      return validationFailure(applicationValidationCopy[error.reason]);
    }

    case "ApplicationNotFoundError": {
      const failure: ModuleFailure = {
        code: "NOT_FOUND",
        message: applicationNotFoundCopy[error.reason],
      };

      return failure;
    }

    case "ApplicationForbiddenError": {
      const failure: ModuleFailure = {
        code: "FORBIDDEN",
        message: applicationForbiddenCopy[error.reason],
      };

      return failure;
    }

    case "ApplicationConflictError": {
      return applicationConflictFailure(error);
    }

    case "ApplicationDatabaseError": {
      const failure: ModuleFailure = {
        code: "DATABASE",
        logCause: error.cause ?? error,
        message: applicationDatabaseCopy[error.reason],
      };

      return failure;
    }

    default: {
      return unreachable(error);
    }
  }
};

const notificationValidationCopy: Record<
  NotificationValidationReason,
  { readonly field?: string; readonly message: string }
> = {
  announcement_missing: { message: "The announcement is missing." },
  attachment_checksum_invalid: {
    field: "attachments",
    message: "The attached file could not be verified.",
  },
  attachment_empty: {
    field: "attachments",
    message: "The file is empty.",
  },
  attachment_limit: {
    field: "attachments",
    message: "Attach up to 3 files.",
  },
  attachment_mime_invalid: {
    field: "attachments",
    message: "Upload a PDF, JPG, or PNG file.",
  },
  attachment_name_missing: {
    field: "attachments",
    message: "The attached file needs a name.",
  },
  attachment_storage_key_invalid: {
    field: "attachments",
    message: "The attached file could not be stored.",
  },
  attachment_too_large: {
    field: "attachments",
    message: "The file is larger than 10 MB.",
  },
  conversation_missing: { message: "The conversation is missing." },
  message_required: { field: "body", message: "Enter a message." },
  message_too_long: {
    field: "body",
    message: "Keep the message to 4000 characters or fewer.",
  },
  notice_recipient_invalid: { message: "The notice recipient is invalid." },
  record_missing: { message: "The record is missing." },
  staff_record_missing: { message: "The staff record is missing." },
  student_record_missing: { message: "The student record is missing." },
};

const notificationNotFoundCopy: Record<NotificationNotFoundReason, string> = {
  conversation: "The conversation is not available.",
  file: "The file is not available.",
  notice: "Notice not found.",
  notification: "Notification not found.",
};

const notificationForbiddenCopy: Record<NotificationForbiddenReason, string> = {
  action_not_allowed: "You do not have permission for this action.",
  student_account_only: "This area belongs to the student account.",
};

const notificationConflictCopy: Record<NotificationConflictReason, string> = {
  conversation_archived:
    "This conversation is archived and read-only. Ask your adviser or the school office to reopen it or start a new request.",
  conversation_closed:
    "This conversation is closed and read-only. Ask your adviser or the school office to reopen it or start a new request.",
  message_save_conflict:
    "This message could not be saved. Reload the conversation and try again.",
  notice_not_failed: "Only a failed notice sends again.",
};

const notificationDatabaseCopy: Record<NotificationDatabaseReason, string> = {
  authorize: "Could not check permissions.",
  check_conversation_record:
    "Could not check the record for this conversation.",
  check_existing_conversation: "Could not check for an existing conversation.",
  check_notification_record: "Could not check the notification record.",
  close_notice_event: "Could not close the notice event.",
  count_failed_notices: "Could not count the failed notices.",
  count_unread_notices: "Could not count the unread notices.",
  create_notice: "Could not create the notice.",
  mark_conversation_read: "Could not mark the conversation as read.",
  mark_notification_read: "Could not mark the notification as read.",
  mark_notifications_read: "Could not mark the notifications as read.",
  mark_notices_read: "Could not mark the notices as read.",
  queue_notice: "Could not queue the notice.",
  read_attachment: "Could not read the attached file.",
  read_conversation: "Could not read the conversation.",
  read_conversation_records: "Could not read your records for conversations.",
  read_conversations: "Could not read the conversations.",
  read_messages: "Could not read the messages.",
  read_notice_queue: "Could not read the notice queue.",
  read_notices: "Could not read the notices.",
  read_notifications: "Could not read your notifications.",
  record_notice_delivery: "Could not record the notice delivery.",
  resend_notice: "Could not resend the notice.",
  send_message: "Could not send the message.",
  send_question: "Could not send the question.",
  start_conversation: "Could not start the conversation.",
};

const notificationUnavailableMessage = (
  error: NotificationUnavailableError
) => {
  if (error.reason === "mailer_not_configured") {
    return "The email service is not configured. Set SMTP_USER and SMTP_PASSWORD.";
  }

  const detail = error.detail?.trim() ?? "";

  return detail.length > 0
    ? `The email was not sent. ${detail}`
    : "The email was not sent.";
};

const mapNotificationFailure = (error: NotificationError) => {
  switch (error._tag) {
    case "NotificationValidationError": {
      return validationFailure(notificationValidationCopy[error.reason]);
    }

    case "NotificationNotFoundError": {
      const failure: ModuleFailure = {
        code: "NOT_FOUND",
        message: notificationNotFoundCopy[error.reason],
      };

      return failure;
    }

    case "NotificationForbiddenError": {
      const failure: ModuleFailure = {
        code: "FORBIDDEN",
        message: notificationForbiddenCopy[error.reason],
      };

      return failure;
    }

    case "NotificationConflictError": {
      const failure: ModuleFailure = {
        code: "CONFLICT",
        message: notificationConflictCopy[error.reason],
      };

      return failure;
    }

    case "NotificationDatabaseError": {
      const failure: ModuleFailure = {
        code: "DATABASE",
        logCause: error.cause ?? error,
        message: notificationDatabaseCopy[error.reason],
      };

      return failure;
    }

    case "NotificationUnavailableError": {
      const failure: ModuleFailure = {
        code: "UNAVAILABLE",
        message: notificationUnavailableMessage(error),
      };

      return failure;
    }

    default: {
      return unreachable(error);
    }
  }
};

export const mapModuleFailure = (cause: unknown) => {
  if (isApplicationError(cause)) {
    return mapApplicationFailure(cause);
  }

  if (isNotificationError(cause)) {
    return mapNotificationFailure(cause);
  }

  return null;
};
