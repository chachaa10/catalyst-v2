import { isAcademicsError } from "@catalyst-v2/core/academics";
import type {
  AcademicsConflictError,
  AcademicsConflictReason,
  AcademicsDatabaseReason,
  AcademicsError,
  AcademicsForbiddenReason,
  AcademicsNotFoundReason,
  AcademicsValidationError,
  AcademicsValidationReason,
} from "@catalyst-v2/core/academics";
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
import { isOjtRecordsError, minutesLabel } from "@catalyst-v2/core/ojt-records";
import type {
  OjtRecordsConflictReason,
  OjtRecordsDatabaseReason,
  OjtRecordsError,
  OjtRecordsForbiddenReason,
  OjtRecordsNotFoundReason,
  OjtRecordsValidationError,
  OjtRecordsValidationIssue,
  OjtRecordsValidationReason,
} from "@catalyst-v2/core/ojt-records";
import { isOrganizationsError } from "@catalyst-v2/core/organizations";
import type {
  OrganizationsConflictReason,
  OrganizationsDatabaseReason,
  OrganizationsError,
  OrganizationsForbiddenReason,
  OrganizationsNotFoundReason,
  OrganizationsValidationReason,
} from "@catalyst-v2/core/organizations";
import { isPlacementError } from "@catalyst-v2/core/placements";
import type {
  PlacementConflictReason,
  PlacementDatabaseReason,
  PlacementError,
  PlacementForbiddenReason,
  PlacementNotFoundReason,
  PlacementValidationError,
  PlacementValidationIssue,
  PlacementValidationReason,
} from "@catalyst-v2/core/placements";
import { isRequirementsError } from "@catalyst-v2/core/requirements";
import type {
  RequirementsConflictError,
  RequirementsConflictReason,
  RequirementsDatabaseReason,
  RequirementsError,
  RequirementsForbiddenReason,
  RequirementsNotFoundReason,
  RequirementsValidationError,
  RequirementsValidationReason,
} from "@catalyst-v2/core/requirements";
import { Schema } from "effect";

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

const academicsValidationCopy: Record<AcademicsValidationReason, string> = {
  actor_invalid: "The actor account is invalid.",
  course_hours_invalid: "Enter 1 to 1000 whole hours.",
  hours_out_of_range: "The hours must be a whole number from 1 to 1000.",
  minutes_invalid: "Enter the target in whole minutes.",
  ojt_start_year_invalid: "Select 3rd year or 4th year.",
  section_code_no_year: "The section code holds no year level.",
  section_duplicate: "A section with this code already exists.",
  section_letter_invalid: "Choose a section letter from A to Z.",
  section_year_mismatch: "The section year must match the program OJT year.",
  term_date_order: "The end date must be after the start date.",
  term_dates_invalid: "Enter valid start and end dates.",
  term_range_too_short:
    "End date must be at least 3 months after the start date.",
};

const academicsValidationMessage = (error: AcademicsValidationError) =>
  error.reason === "section_duplicate" && error.code !== undefined
    ? `Section ${error.code} already exists for this program and term. Choose another letter.`
    : academicsValidationCopy[error.reason];

const academicsNotFoundCopy: Record<AcademicsNotFoundReason, string> = {
  adviser: "Unknown adviser.",
  course: "Unknown course.",
  program: "Program not found.",
  program_unknown: "Unknown program.",
  section: "Section not found.",
  section_course: "Section course not found.",
  section_course_unknown: "Unknown section course.",
  section_unknown: "Unknown section.",
  student: "Unknown student.",
  term: "Term not found.",
  term_unknown: "Unknown term.",
};

const academicsForbiddenCopy: Record<AcademicsForbiddenReason, string> = {
  action_not_allowed: "You do not have permission for this action.",
  program_target_adviser_only:
    "Only an adviser assigned to the program sets its target.",
};

const academicsConflictCopy: Record<AcademicsConflictReason, string> = {
  active_placement_exists:
    "End the active placement before you change the section.",
  active_term_exists: "Only one active term is allowed.",
  active_term_exists_close:
    "Only one active term is allowed. Close the active term first.",
  adviser_inactive:
    "Choose an active adviser. The account is deactivated or archived.",
  adviser_role: "Choose an active adviser account.",
  duplicate_record: "A record with this code already exists.",
  enrollment_program_mismatch:
    "Choose a section course in the student program.",
  enrollment_year_mismatch:
    "Choose a section course for the student year level.",
  section_already_archived: "This section is already archived.",
  section_archived: "This section is archived. Restore it first.",
  section_archived_plain: "This section is archived.",
  section_code_exists: "A section with this code already exists.",
  section_course_already_archived: "This section course is already archived.",
  section_course_archived: "This section course is archived. Restore it first.",
  section_course_archived_plain: "This section course is archived.",
  section_course_in_use:
    "Cannot archive a section course with active enrollments or placements.",
  section_course_inactive_term: "Choose a section course in the active term.",
  section_course_not_archived: "This section course is not archived.",
  section_has_courses:
    "Cannot archive a section that still has section courses.",
  section_not_archived: "This section is not archived.",
  section_restore_first: "Restore the section before the course.",
  term_active_archive: "Cannot archive the active term. Close it first.",
  term_already_archived: "This term is already archived.",
  term_archived: "This term is archived. Restore it first.",
  term_archived_plain: "This term is archived.",
  term_code_exists: "A term with this code already exists.",
  term_has_sections: "Cannot archive a term that still has sections.",
  term_not_archived: "This term is not archived.",
  term_overlap: "Term dates overlap an existing term.",
  term_restore_first: "Restore the term before the section.",
  term_transition_invalid: "The term cannot change to that state.",
};

const academicsConflictMessage = (error: AcademicsConflictError) =>
  error.reason === "term_transition_invalid"
    ? `Cannot move a term from ${error.from ?? ""} to ${error.to ?? ""}.`
    : academicsConflictCopy[error.reason];

const academicsDatabaseCopy: Record<AcademicsDatabaseReason, string> = {
  archive_section: "Could not archive the section.",
  archive_section_course: "Could not archive the section course.",
  archive_term: "Could not archive the term.",
  assign_section_course: "Could not assign the section course.",
  authorize: "Could not check permissions.",
  create_section: "Could not create the section.",
  create_section_course: "Could not add the section course.",
  create_term: "Could not create the term.",
  get_active_term: "Could not read the active term.",
  list_advisers: "Could not read advisers.",
  list_courses: "Could not list the courses.",
  list_programs: "Could not list the programs.",
  list_section_courses: "Could not list the section courses.",
  list_sections: "Could not list the sections.",
  list_term_ranges: "Could not list term dates.",
  list_terms: "Could not list the terms.",
  read_audit: "Could not read the audit trail.",
  read_school_calendar: "Could not read the school calendar.",
  read_section: "Could not read the section.",
  read_section_course: "Could not read the section course.",
  read_term: "Could not read the term.",
  reassign_adviser: "Could not reassign the adviser.",
  restore_section: "Could not restore the section.",
  restore_section_course: "Could not restore the section course.",
  restore_term: "Could not restore the term.",
  set_program_hours_target: "Could not change the program hours target.",
  set_program_ojt_start: "Could not change the OJT start year.",
  set_term_state: "Could not change the term state.",
  update_course_hours: "Could not save the OJT hours.",
  update_section: "Could not update the section.",
  update_term: "Could not update the term.",
};

const mapAcademicsFailure = (error: AcademicsError) => {
  switch (error._tag) {
    case "AcademicsValidationError": {
      const failure: ModuleFailure = {
        code: "VALIDATION",
        message: academicsValidationMessage(error),
      };

      return failure;
    }

    case "AcademicsNotFoundError": {
      const failure: ModuleFailure = {
        code: "NOT_FOUND",
        message: academicsNotFoundCopy[error.reason],
      };

      return failure;
    }

    case "AcademicsForbiddenError": {
      const failure: ModuleFailure = {
        code: "FORBIDDEN",
        message: academicsForbiddenCopy[error.reason],
      };

      return failure;
    }

    case "AcademicsConflictError": {
      const failure: ModuleFailure = {
        code: "CONFLICT",
        message: academicsConflictMessage(error),
      };

      return failure;
    }

    case "AcademicsDatabaseError": {
      const failure: ModuleFailure = {
        code: "DATABASE",
        logCause: error.cause ?? error,
        message: academicsDatabaseCopy[error.reason],
      };

      return failure;
    }

    default: {
      return unreachable(error);
    }
  }
};

const requirementValidationCopy: Record<
  Exclude<
    RequirementsValidationReason,
    | "file_problem"
    | "file_type_invalid"
    | "folder_draft_missing"
    | "folder_file_missing"
    | "folder_item_file_problem"
    | "folder_not_ready"
    | "folder_revision_file_missing"
  >,
  string
> = {
  choose_file_again: "Choose the file again. We could not find your upload.",
  choose_uploaded_file_again:
    "Choose the uploaded file again. We could not find your upload.",
  choose_your_uploaded_file_again: "Choose your uploaded file again.",
  draft_file_required: "Upload a file before you submit this requirement.",
  file_empty: "The file is empty.",
  file_failed_safety_check:
    "This file failed the safety check. Upload a clean PDF before submitting.",
  file_infected_scan: "The file failed the safety scan. Upload another file.",
  file_too_large: "The file is larger than 10 MB.",
  folder_draft_field_too_long:
    "Keep the company name and the address under 200 characters.",
  folder_file_choose_again: "Choose the file again.",
  folder_file_not_owned: "Each file must belong to you.",
  folder_nothing_to_submit:
    "All three initial documents are already submitted or approved.",
  notes_too_long: "Keep the submission notes to 1000 characters or fewer.",
  revision_file_required:
    "Upload the corrected file before you submit the revision.",
  student_record_missing: "The student record is missing.",
  student_record_not_found: "The student record was not found.",
  template_version_invalid: "Choose a valid template version.",
};

const requirementFileProblemMessage = (
  kind: RequirementsValidationError["fileProblem"]
) => {
  if (kind === "file_empty") {
    return "The file is empty.";
  }

  if (kind === "file_too_large") {
    return "The file is larger than 10 MB.";
  }

  if (kind === "file_infected_scan") {
    return "The file failed the safety scan. Upload another file.";
  }

  if (kind === "file_failed_safety_check") {
    return "This file failed the safety check. Upload a clean PDF before submitting.";
  }

  return "Upload the file in an accepted format.";
};

const requirementValidationMessage = (error: RequirementsValidationError) => {
  if (error.reason === "file_type_invalid") {
    const label = error.allowedFormatsLabel ?? "PDF";

    return label === "PDF" ? "Upload a PDF file." : `Upload a ${label} file.`;
  }

  if (error.reason === "file_problem") {
    return requirementFileProblemMessage(error.fileProblem);
  }

  if (error.reason === "folder_draft_missing") {
    return `Submit the draft for ${error.label ?? "this requirement"} before submitting the folder.`;
  }

  if (error.reason === "folder_file_missing") {
    return `Upload a file for ${error.label ?? "this requirement"} before submitting the folder.`;
  }

  if (error.reason === "folder_revision_file_missing") {
    return `Upload the corrected file for ${error.label ?? "this requirement"} before you submit the revision.`;
  }

  if (error.reason === "folder_item_file_problem") {
    return `${error.label ?? "This requirement"}: ${requirementFileProblemMessage(error.fileProblem)}`;
  }

  if (error.reason === "folder_not_ready") {
    return (
      error.reasons?.join(" ") ?? "The initial folder is not ready to submit."
    );
  }

  return requirementValidationCopy[error.reason];
};

const requirementsNotFoundCopy: Record<RequirementsNotFoundReason, string> = {
  placement: "Placement not found.",
  requirement: "Requirement not found.",
  submission: "Submission not found.",
  template: "Template not found.",
};

const requirementsForbiddenCopy: Record<RequirementsForbiddenReason, string> = {
  action_not_allowed: "You do not have permission for this action.",
  discard_file_not_owned: "You can only discard a file you uploaded.",
  file_not_owned: "You can only use a file you uploaded.",
  student_account_only: "The requirements belong to the student account.",
};

const requirementsConflictCopy: Record<RequirementsConflictReason, string> = {
  already_approved: "This requirement is already approved.",
  already_submitted_review:
    "This requirement is already submitted for adviser review.",
  approved_cannot_remove:
    "Approved files cannot be removed. Request a correction through Help and requests.",
  approved_cannot_replace:
    "Approved files cannot be replaced. Request a correction through Help and requests.",
  draft_not_open: "This requirement is not open for a new file.",
  file_already_submitted: "This file is already submitted for adviser review.",
  file_not_open: "This requirement is not open for a new file.",
  file_not_ready: "The file is not ready for review.",
  file_under_review:
    "This file is under adviser review. Wait for the review decision.",
  folder_already_submitted:
    "The initial folder was already submitted. Reload the page to see the current status.",
  folder_awaiting_check: "The folder waits for the adviser check.",
  folder_item_superseded: "This requirement was superseded.",
  folder_item_waived: "This requirement was waived.",
  folder_placement_missing:
    "The student holds no placement for the folder draft.",
  folder_placement_required:
    "Confirm your placement before submitting the initial folder.",
  hours_gate_locked:
    "Final requirements open when official approved hours reach the target.",
  hours_target_missing:
    "The school has not confirmed the hours target for this program.",
  no_draft: "There is no draft to remove.",
  placement_closed: "This placement is closed. Records are read-only.",
  placement_required: "Requirements open after placement confirmation.",
  rejected_cannot_remove: "Rejected files cannot be removed.",
  rejected_cannot_replace:
    "Rejected files cannot be replaced. Request a correction through Help and requests.",
  remove_not_allowed: "Only a draft or a corrected replacement can be removed.",
  requirement_already_submitted:
    "This requirement was already submitted. Reload the page to see the current status.",
  requirement_locked: "This requirement is not open for changes.",
  requirement_superseded: "This requirement was superseded.",
  requirement_waived: "This requirement was waived.",
  revision_file_only_removable:
    "Only the corrected file uploaded after the review can be removed.",
  submit_not_allowed: "Only a draft or returned requirement can be submitted.",
  submit_not_allowed_status: "This requirement cannot be submitted now.",
  submit_rejected_file:
    "Rejected files cannot be submitted. Request a correction through Help and requests.",
  submitted_cannot_remove:
    "Submitted files cannot be removed while waiting for review.",
  template_locked:
    "The evaluation form opens after approved hours reach the target.",
  template_not_ready: "The template file is not ready.",
};

const requirementMinutesLabel = (minutes: number) => {
  const whole = Math.max(0, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;

  if (hours === 0) {
    return `${rest} min`;
  }

  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
};

const requirementsConflictMessage = (error: RequirementsConflictError) => {
  if (error.reason === "folder_item_superseded") {
    return `${error.label ?? "This requirement"} was superseded.`;
  }

  if (error.reason === "folder_item_waived") {
    return `${error.label ?? "This requirement"} was waived.`;
  }

  if (error.reason === "hours_gate_locked") {
    const approved = requirementMinutesLabel(error.approvedMinutes ?? 0);
    const target = requirementMinutesLabel(error.targetMinutes ?? 0);

    return `Official approved hours are ${approved} of ${target}. Final requirements open when official hours reach ${target}.`;
  }

  return requirementsConflictCopy[error.reason];
};

const requirementsDatabaseCopy: Record<RequirementsDatabaseReason, string> = {
  authorize: "Could not check permissions.",
  delete_folder_draft: "Could not remove the draft.",
  discard_upload: "Could not discard the uploaded file.",
  read_folder_clearance: "Could not read the folders.",
  read_folder_draft: "Could not read the draft.",
  read_requirements: "Could not read the requirements.",
  read_template: "Could not read the requirement template.",
  read_upload_file: "Could not read the uploaded file.",
  remove_draft: "Could not remove the draft.",
  save_draft: "Could not save the draft.",
  submit_folder: "Could not submit the folder.",
  submit_requirement: "Could not submit the requirement.",
};

const mapRequirementsFailure = (error: RequirementsError) => {
  switch (error._tag) {
    case "RequirementsValidationError": {
      const failure: ModuleFailure = {
        code: "VALIDATION",
        message: requirementValidationMessage(error),
      };

      return failure;
    }

    case "RequirementsNotFoundError": {
      const failure: ModuleFailure = {
        code: "NOT_FOUND",
        message: requirementsNotFoundCopy[error.reason],
      };

      return failure;
    }

    case "RequirementsForbiddenError": {
      const failure: ModuleFailure = {
        code: "FORBIDDEN",
        message: requirementsForbiddenCopy[error.reason],
      };

      return failure;
    }

    case "RequirementsConflictError": {
      const failure: ModuleFailure = {
        code: "CONFLICT",
        message: requirementsConflictMessage(error),
      };

      return failure;
    }

    case "RequirementsDatabaseError": {
      const failure: ModuleFailure = {
        code: "DATABASE",
        logCause: error.cause ?? error,
        message: requirementsDatabaseCopy[error.reason],
      };

      return failure;
    }

    default: {
      return unreachable(error);
    }
  }
};

const organizationsValidationCopy: Record<
  OrganizationsValidationReason,
  string
> = {
  company_name_address_required: "Enter the company name and address.",
  company_required: "Choose the company to join.",
  employer_account_invalid: "The employer account is invalid.",
  proof_file_missing: "Attach proof of authority for this company.",
  proof_required: "Attach proof of authority for this company.",
  reason_required: "The reason is needed.",
  reviewer_account_invalid: "The reviewer account is invalid.",
};

const organizationsNotFoundCopy: Record<OrganizationsNotFoundReason, string> = {
  company: "Company not found.",
  membership: "Membership not found.",
};

const organizationsForbiddenCopy: Record<OrganizationsForbiddenReason, string> =
  {
    action_not_allowed: "You do not have permission for this action.",
    active_employer_only: "An active employer account asks to join a company.",
    active_membership_required:
      "An active membership is needed to read the company placements.",
    company_account_only: "The company placements belong to a company account.",
    employer_account_only: "The membership belongs to the employer account.",
  };

const organizationsConflictCopy: Record<
  Exclude<OrganizationsConflictReason, "company_already_held">,
  string
> = {
  company_decision_invalid: "This company cannot take that decision.",
  company_not_rejected: "Only a rejected company can be resubmitted.",
  employer_holds_another_company:
    "This employer already belongs to another company in this institution.",
  membership_claim_pending: "A claim for this company is already pending.",
  membership_decision_invalid: "This membership cannot take that decision.",
};

const organizationsDatabaseCopy: Record<OrganizationsDatabaseReason, string> = {
  authorize: "Could not check permissions.",
  create_company: "Could not create the company.",
  decide_company: "Could not decide the company.",
  decide_membership: "Could not decide the membership.",
  institution_missing: "No institution is available for the company.",
  read_account: "Could not read the account.",
  read_companies: "Could not read the companies.",
  read_company: "Could not read the company.",
  read_memberships: "Could not read the memberships.",
  read_membership: "Could not read the membership.",
  read_placements: "Could not read the placements.",
  request_membership: "Could not request the membership.",
  resubmit_company: "Could not resubmit the company.",
};

const mapOrganizationsFailure = (error: OrganizationsError) => {
  switch (error._tag) {
    case "OrganizationsValidationError": {
      const failure: ModuleFailure = {
        code: "VALIDATION",
        message: organizationsValidationCopy[error.reason],
      };

      return failure;
    }

    case "OrganizationsNotFoundError": {
      const failure: ModuleFailure = {
        code: "NOT_FOUND",
        message: organizationsNotFoundCopy[error.reason],
      };

      return failure;
    }

    case "OrganizationsForbiddenError": {
      const failure: ModuleFailure = {
        code: "FORBIDDEN",
        message: organizationsForbiddenCopy[error.reason],
      };

      return failure;
    }

    case "OrganizationsConflictError": {
      const failure: ModuleFailure = {
        code: "CONFLICT",
        message:
          error.reason === "company_already_held"
            ? `The school already holds ${error.companyName ?? ""} at that address. Ask to join it instead of adding a second record.`
            : organizationsConflictCopy[error.reason],
      };

      return failure;
    }

    case "OrganizationsDatabaseError": {
      const failure: ModuleFailure = {
        code: "DATABASE",
        logCause: error.cause ?? error,
        message: organizationsDatabaseCopy[error.reason],
      };

      return failure;
    }

    default: {
      return unreachable(error);
    }
  }
};

interface CopyParams {
  readonly kind?: string | undefined;
  readonly latestRevision?: number | undefined;
  readonly recordedMinutes?: number | undefined;
  readonly gate?: "hours_short" | "hours_target_missing" | undefined;
  readonly status?: string | undefined;
  readonly startDate?: string | undefined;
  readonly params?: Readonly<Record<string, number | string>> | undefined;
}

const finiteNumber = Schema.is(Schema.Finite);
const textValue = Schema.is(Schema.String);

const paramNumber = (params: CopyParams, key: string, fallback: number) => {
  const value = params.params?.[key];

  return finiteNumber(value) ? value : fallback;
};

const paramText = (params: CopyParams, key: string) => {
  const value = params.params?.[key];

  return textValue(value) ? value : "";
};

type PlacementValidationCopy = Record<
  PlacementValidationReason,
  (context: CopyParams) => string
>;

const placementValidationCopy: PlacementValidationCopy = {
  announcement_title_too_short: () =>
    "Write a title with 3 characters or more.",
  announcement_title_too_long: () => "Keep the title to 120 characters.",
  announcement_body_too_short: () =>
    "Write the notice with 10 characters or more.",
  announcement_body_too_long: () => "Keep the notice to 2000 characters.",
  announcement_ends_at_invalid: () => "Enter a valid end date.",
  announcement_ends_at_not_after_now: () =>
    "Enter an end time after the posting time.",
  announcement_acknowledgment_not_required: () =>
    "This notice does not require acknowledgment.",
  announcement_no_changes: () => "Change at least one field.",
  reason_too_short: () => "Write a reason with 5 characters or more.",
  reason_too_long: () => "Keep the reason to 500 characters.",
  template_instructions_too_short: () =>
    "Write the instructions with 10 characters or more.",
  template_instructions_too_long: () =>
    "Keep the instructions to 2000 characters.",
  template_file_required: () => "Attach the template file.",
  template_file_choose_again: () => "Choose the template file again.",
  template_file_not_ready: () => "The template file is not ready.",
  template_kind_unknown: () => "Choose a known template kind.",
  clearance_route_conflict: () =>
    "Choose a Catalyst offer or an outside company, not both.",
  clearance_route_missing: () =>
    "Choose the accepted offer or enter the outside company.",
  clearance_outside_host_required: () =>
    "Enter the outside company name and address.",
  clearance_expected_revision_invalid: () =>
    "Reload the folder. The decision needs the copy that waits for a check.",
  clearance_dates_required: () =>
    "Enter the start and end dates from the acceptance form.",
  clearance_end_after_start: () => "The end date must follow the start date.",
  clearance_supervisor_required: () =>
    "Enter the supervisor name from the acceptance form.",
  evidence_required: (context) =>
    `Attach the ${(context.kind ?? "").replaceAll("_", " ")} file.`,
  evidence_not_owned: () => "Each file must belong to you.",
  evidence_file_invalid: () => "Choose the file again.",
  student_record_missing: () => "The student record is missing.",
  end_reason_required: () => "A reason is needed to end a placement.",
  effective_date_required: () => "An effective date is needed.",
  reassign_adviser_required: () => "Choose the new adviser.",
  adviser_scope_invalid: () => "Choose an adviser of this school.",
  external_company_verified_required: () =>
    "Choose a verified company from the directory.",
  external_company_details_required: () => "Enter the company details.",
  external_evidence_version_required: () => "Enter the evidence version label.",
  external_proof_required: () => "Upload a proof of acceptance file.",
  external_proof_upload_required: () =>
    "Upload a proof of acceptance before submitting.",
  external_proof_not_owned: () =>
    "Upload the proof of acceptance from your own account.",
  external_proof_mime_invalid: () => "Upload a PDF, JPG, or PNG file.",
  external_proof_infected: () =>
    "The file did not pass the safety check. Upload a different file.",
  external_proof_infected_save: () => "The file did not pass the safety check.",
  external_proof_too_large: () => "The file is larger than 10 MB.",
  external_proof_name_missing: () => "The uploaded file has no name.",
  external_internship_position_required: () =>
    "Enter the internship position title.",
  external_internship_responsibilities_required: () =>
    "Describe the internship responsibilities.",
  external_internship_location_required: () =>
    "Enter the onsite work location.",
  external_internship_schedule_required: () => "Enter the work schedule.",
  external_date_order_invalid: () =>
    "Enter an end date on or after the start date.",
  external_supervisor_name_required: () => "Enter the supervisor name.",
  external_supervisor_position_required: () => "Enter the supervisor position.",
  external_supervisor_contact_required: () =>
    "Enter an email address or phone number for the supervisor.",
  external_supervisor_contact_too_long: () =>
    "Keep the supervisor contact details within 100 characters.",
  external_student_school_record_internship: () =>
    "Your student account needs a school record before you can register an external internship.",
  external_student_school_record_company: () =>
    "Your student account needs a school record before you can register an external company.",
  external_duplicate_unconfirmed: () =>
    "Possible duplicate company found. Continue to step 1 and confirm continuing as a new company.",
  external_placement_acknowledgment_required: () =>
    "Tick the acknowledgment before confirming your placement.",
};

const placementConflictCopy: Record<
  PlacementConflictReason,
  (context: CopyParams) => string
> = {
  announcement_file_infected: () =>
    "The file failed the safety scan and is not available.",
  announcement_not_active: () =>
    "This notice is no longer active, so it cannot be acknowledged.",
  clearance_already_exists: () => "The folder already holds a clearance.",
  clearance_no_pending_copy: () =>
    "The folder holds no copy that waits for a check.",
  clearance_revision_newer: (context) =>
    `A newer copy arrived. Revision ${context.latestRevision ?? 0} waits for a check.`,
  external_account_inactive_confirmation: () =>
    "Your student account is not active for placement confirmation.",
  external_company_edit_locked: () =>
    "This company record can no longer be edited. Choose a verified company or propose a new company.",
  external_company_unavailable: () =>
    "The verified company is no longer available. Choose a verified company or propose a new one.",
  external_company_verification_invalid: () =>
    "The company verification is no longer valid. Ask your adviser or Company Manager to review it again.",
  external_concurrent_confirmation: () =>
    "Another placement or registration was confirmed at the same time. Reload and check your records.",
  external_draft_only_discardable: () =>
    "Only a draft request can be discarded.",
  external_file_infected_download: () =>
    "The file did not pass the safety check and cannot be downloaded.",
  external_not_enrolled_active_term: () =>
    "You are not enrolled in the active academic term.",
  external_ongoing_placement_blocks_registration: () =>
    "You already have an ongoing placement. New registration stays blocked while a placement is in progress.",
  external_ongoing_placement_exists: () =>
    "You already have an ongoing placement.",
  external_ongoing_registration_exists: () =>
    "You already have an ongoing external registration. Resume or view that request instead.",
  external_other_registration_in_progress: () =>
    "You already have another external registration in progress.",
  external_program_inactive_confirmation: () =>
    "Your academic program is not active for placement confirmation.",
  external_proof_no_longer_valid: () =>
    "The proof of acceptance is no longer valid. Upload a valid file before confirming.",
  external_proof_save_infected: () => "The file did not pass the safety check.",
  external_request_already_confirmed: () =>
    "This request is already confirmed.",
  external_request_locked_change: () =>
    "This request is locked for review. Only drafts and returned requests can change.",
  external_request_locked_submit: () =>
    "This request is locked for review. Only drafts and returned requests can be submitted.",
  external_request_not_awaiting_confirmation: () =>
    "This request is not waiting for confirmation.",
  external_withdraw_locked: () =>
    "This request can no longer be withdrawn before confirmation.",
  file_not_ready_review: () => "The file is not ready for review.",
  notice_closed: () => "The notice is already closed.",
  pef_hours_gate: (context) => {
    const base =
      context.gate === "hours_target_missing"
        ? "The school has not confirmed the hours target for this program."
        : "The recorded hours do not reach the program target yet.";

    return `${base} Recorded ${minutesLabel(context.recordedMinutes ?? 0)}.`;
  },
  pef_unavailable: () =>
    "The PEF opens after the adviser clears a placement and records hours.",
  placement_adviser_unchanged: () =>
    "The placement already holds this adviser.",
  placement_not_active_end: () => "Only an active placement can end.",
  placement_not_active_move: () => "Only an active placement moves.",
  placement_offer_not_accepted: () => "The offer is not accepted yet.",
  student_no_active_enrollment: () => "The student holds no active enrollment.",
  template_file_not_ready: () => "The template file is not ready.",
};

const placementNotFoundCopy: Record<PlacementNotFoundReason, string> = {
  announcement: "Announcement not found.",
  announcement_file: "File not available.",
  application: "Application not found.",
  clearance_folder: "Clearance folder not found.",
  file: "File not found.",
  no_section_course: "The account holds no section course.",
  notice: "Notice not found.",
  placement: "Placement not found.",
  registration_request: "Registration request not found.",
  section_course: "Section course not found.",
  student_account: "Student account not found.",
  student_no_placement: "The student holds no placement.",
  submission: "Submission not found.",
  template: "Template not found.",
  weekly_report: "Weekly report not found.",
};

const placementForbiddenCopy: Record<PlacementForbiddenReason, string> = {
  action_not_allowed: "You do not have permission for this action.",
  adviser_detail_adviser_only:
    "The adviser detail belongs to the adviser account.",
  adviser_list_adviser_only: "The adviser list belongs to the adviser account.",
  announcement_student_only: "The announcement belongs to the student account.",
  external_registration_student_only:
    "External internship registration belongs to a student account.",
  notice_adviser_only: "The notice belongs to the adviser account.",
  publish_adviser_only: "Only the adviser publishes a template.",
  queue_adviser_only: "The queue belongs to the adviser account.",
  report_history_role_account: "The report history belongs to a role account.",
  revision_history_role_account:
    "The revision history belongs to a role account.",
  reviewer_handover_admin_only: "The reviewer handover belongs to the Admin.",
  section_board_student_only:
    "The section board belongs to the student account.",
  section_context_role_account:
    "The section context belongs to a role account.",
  section_course_other_adviser:
    "The section course belongs to another adviser.",
  student_placement_read_student_only:
    "The student placement read belongs to the student account.",
  student_placement_student_only:
    "The student placement belongs to the student account.",
  student_schedule_student_only:
    "The student schedule belongs to the student account.",
  templates_role_account:
    "The templates belong to a student or an adviser account.",
  week_list_role_account: "The week list belongs to a role account.",
  week_read_role_account: "The week read belongs to a role account.",
};

const placementDatabaseCopy: Record<PlacementDatabaseReason, string> = {
  acknowledge_announcement: "Could not acknowledge the announcement.",
  authorize: "Could not check permissions.",
  check_ongoing_registration: "Could not check your ongoing registration.",
  check_placement: "Could not check your placement.",
  confirm_external_placement: "Could not confirm the external placement.",
  discard_draft: "Could not discard the draft.",
  post_notice: "Could not post the notice.",
  publish_template: "Could not publish the template.",
  read_account_key: "Could not read your account key.",
  read_adviser_placements: "Could not read the adviser placements.",
  read_adviser_queue: "Could not read the adviser queue.",
  read_advisers: "Could not read the advisers.",
  read_announcement: "Could not read the announcement.",
  read_announcement_file: "Could not read the announcement file.",
  read_announcements: "Could not read the announcements.",
  read_external_requests: "Could not read your external requests.",
  read_folders: "Could not read the folders.",
  read_notice: "Could not read the notice.",
  read_notices: "Could not read the notices.",
  read_placement: "Could not read the placement.",
  read_placements: "Could not read placements.",
  read_proof_file: "Could not read the proof file.",
  read_registration_request: "Could not read the registration request.",
  read_report_history: "Could not read the report history.",
  read_schedule: "Could not read the schedule.",
  read_section_courses: "Could not read the section courses.",
  read_signed_revisions: "Could not read the signed revisions.",
  read_signed_weeks: "Could not read the signed weeks.",
  read_template: "Could not read the template.",
  read_templates: "Could not read the templates.",
  read_uploaded_file: "Could not read the uploaded file.",
  read_verified_company: "Could not read the verified company.",
  read_weekly_report: "Could not read the weekly report.",
  reassign_adviser: "Could not reassign the adviser.",
  record_proof: "Could not record the proof of acceptance.",
  remove_notice: "Could not remove the notice.",
  save_acceptance_evidence: "Could not save the acceptance evidence.",
  save_company_details: "Could not save the company details.",
  save_draft: "Could not save the draft.",
  save_folder_check: "Could not save the folder check.",
  save_internship_details: "Could not save the internship details.",
  save_notice: "Could not save the notice.",
  save_supervisor_details: "Could not save the supervisor details.",
  search_verified_companies: "Could not search verified companies.",
  submit_folder: "Could not submit the folder.",
  submit_registration: "Could not submit the registration.",
  withdraw_request: "Could not withdraw the request.",
  write_placement: "Could not write the placement.",
};

const placementValidationFailure = (error: PlacementValidationError) => {
  const issues: readonly PlacementValidationIssue[] = error.issues ?? [
    {
      field: error.field,
      reason: error.reason,
    },
  ];

  const fieldErrors: Record<string, string> = {};
  let message = "";

  for (const issue of issues) {
    const text = placementValidationCopy[issue.reason]({ kind: error.kind });

    if (message === "") {
      message = text;
    }

    if (issue.field !== undefined && fieldErrors[issue.field] === undefined) {
      fieldErrors[issue.field] = text;
    }
  }

  const failure: ModuleFailure = {
    code: "VALIDATION",
    message,
  };

  if (Object.keys(fieldErrors).length === 0) {
    return failure;
  }

  return { ...failure, fieldErrors };
};

const mapPlacementFailure = (error: PlacementError) => {
  switch (error._tag) {
    case "PlacementValidationError": {
      return placementValidationFailure(error);
    }

    case "PlacementNotFoundError": {
      return {
        code: "NOT_FOUND",
        message: placementNotFoundCopy[error.reason],
      };
    }

    case "PlacementForbiddenError": {
      return {
        code: "FORBIDDEN",
        message: placementForbiddenCopy[error.reason],
      };
    }

    case "PlacementConflictError": {
      return {
        code: "CONFLICT",
        message: placementConflictCopy[error.reason]({
          gate: error.gate,
          latestRevision: error.latestRevision,
          recordedMinutes: error.recordedMinutes,
        }),
      };
    }

    case "PlacementDatabaseError": {
      return {
        code: "DATABASE",
        logCause: error.cause ?? error,
        message: placementDatabaseCopy[error.reason],
      };
    }

    default: {
      return unreachable(error);
    }
  }
};

type OjtRecordsValidationCopy = Record<
  OjtRecordsValidationReason,
  (context: CopyParams) => string
>;

const ojtRecordsValidationCopy: OjtRecordsValidationCopy = {
  file_choose_again: () => "Choose the file again.",
  file_not_owned: () => "Each file must belong to you.",
  future_date_invalid: () =>
    "Future dates are not allowed. Use today or an earlier date.",
  hash_mismatch: () => "The file hash does not match the signed report.",
  journal_body_required: () => "Write the journal entry.",
  journal_body_too_long: () =>
    "Keep the journal entry to 4000 characters or fewer.",
  journal_entry_date_invalid: () => "Enter a valid entry date.",
  journal_entry_date_future: () =>
    "Future dates are not allowed. Use today or an earlier date.",
  journal_entry_invalid: () => "Check the journal entry and try again.",
  journal_note_body_required: () => "Write the note.",
  journal_note_body_too_long: () => "Keep the note to 4000 characters.",
  journal_note_date_invalid: () => "Enter the note date.",
  journal_note_invalid: () => "Check the journal entry and try again.",
  narrative_report_required: () => "Attach the finished report.",
  placement_record_address_invalid: () => "Enter a placement record address.",
  placement_record_missing: () => "The placement record is missing.",
  reason_too_short: () => "Write a reason with 5 characters or more.",
  signed_minutes_required: () => "Enter the signed minutes.",
  signed_minutes_too_large: () => "The signed minutes are too large.",
  signed_report_required: () => "Attach the signed report.",
  student_record_missing: () => "The student record is missing.",
  time_after_completion: (context) =>
    `You can record attendance only up to ${paramText(context, "date")}.`,
  time_before_start: (context) =>
    `You can record attendance from your official start date (${paramText(context, "date")}).`,
  time_break_negative: () => "Break minutes cannot be negative.",
  time_break_too_large: () =>
    "Break minutes must be less than the worked time.",
  time_end_after_start: () => "The end time must be after the start time.",
  time_end_invalid: () => "Enter a valid end time.",
  time_excess_explanation: (context) =>
    `Explain the extra time over the ${paramNumber(context, "dailyLimitMinutes", 480)}-minute daily limit.`,
  time_future_overnight: () =>
    "Overnight work cannot extend into a future date.",
  time_interval_end_invalid: (context) =>
    `${paramText(context, "label")}: enter a valid end time.`,
  time_interval_order: (context) =>
    `${paramText(context, "label")} must end after it starts.`,
  time_interval_start_invalid: (context) =>
    `${paramText(context, "label")}: enter a valid start time.`,
  time_interval_unfinished: () =>
    "This interval has not finished yet. Record only completed work.",
  time_intervals_limit: (context) =>
    `Use up to ${paramNumber(context, "max", 6)} work intervals.`,
  time_intervals_overlap: (context) =>
    `Work intervals must not overlap. Check interval ${paramNumber(context, "interval", 0)}.`,
  time_intervals_required: () => "Add at least one work interval.",
  time_midnight_multiple: () => "Only one interval can cross midnight.",
  time_midnight_not_last: () => "Only the last interval can cross midnight.",
  time_off_schedule_explanation: () =>
    "Explain why you worked outside your approved schedule.",
  time_overnight_edit: () =>
    "Overnight work saves two day records. Edit each saved day record separately.",
  time_record_invalid: () => "Check the time record and try again.",
  time_start_invalid: () => "Enter a valid start time.",
  time_work_date_invalid: () => "Enter a valid work date.",
  war_accomplishment_missing: () =>
    "Describe what you accomplished for this day.",
  war_accomplishment_too_short: () =>
    "Describe what you accomplished for this day in at least 10 characters.",
  war_acknowledgment_required: () =>
    "Confirm that this report is accurate and matches the signed PDF.",
  war_content_hash_stale: () => "Print the updated summary and sign it again.",
  war_day_accomplishment_required: () => "Write the work for each day.",
  war_day_date_required: () => "Enter the day date.",
  war_day_minutes_invalid: () => "Enter each day between 0 and 1440 minutes.",
  war_day_outside_week: () => "Each day must fall inside the report week.",
  war_day_range_order: () => "Each time range must end after it starts.",
  war_day_range_outside: () => "Each time range must fall inside one day.",
  war_days_required: () => "Enter at least one day.",
  war_draft_invalid: () => "Check the report before submitting.",
  war_hash_invalid: () => "The file hash is not valid.",
  war_report_content_hash_changed: () =>
    "The report changed after it was printed. Print and sign the updated report again.",
  war_report_day_outside_week: () =>
    "Only days in this report week can hold accomplishments.",
  war_report_invalid: () => "Check the report before submitting.",
  war_report_time_records_draft: () =>
    "Submit your time records for this week first. Weekly reports accept attendance once a record leaves draft.",
  war_report_time_records_missing: () =>
    "Record attendance in Time records before submitting the weekly report.",
  war_sign_invalid: () => "Check the report before submitting.",
  war_signed_pdf_invalid: () => "Attach the signed weekly report PDF.",
  war_time_records_draft: () =>
    "Submit your time records for this week first. Weekly reports accept attendance once a record leaves draft.",
  war_time_records_missing: () =>
    "Record attendance in Time records before submitting the weekly report.",
  war_week_invalid_save: () => "Choose a valid week to save.",
  war_week_invalid_submit: () => "Choose a valid week before submitting.",
  war_week_outside_authorized: () =>
    "That week is outside your authorized placement dates.",
  war_week_start_required: () => "Enter the week start date.",
  war_week_total_too_large: () => "The week total is too large.",
};

const ojtRecordsConflictCopy: Record<
  OjtRecordsConflictReason,
  (context: CopyParams) => string
> = {
  file_not_ready_review: () => "The file is not ready for review.",
  journal_duplicate_date: () =>
    "You already have a journal entry for that date.",
  journal_not_active: () =>
    "Journal entries need an active placement. Your placement is not active yet.",
  narrative_report_cannot_accept: () => "The report cannot be accepted.",
  narrative_report_cannot_submit: () => "The report cannot be submitted.",
  report_holds_decision: () => "The report holds a decision.",
  report_not_active: () => "The placement is not active.",
  report_not_under_review: () => "The report is not under review.",
  report_already_counts: () => "The report already counts.",
  report_week_overlaps: () => "The week overlaps another report.",
  signed_copy_adviser_holds: () => "The adviser holds the signed copy.",
  signed_copy_on_file: () => "A signed copy is on file for this week.",
  signed_report_already_on_file: () =>
    "This signed report is already on file for another week. It counts once.",
  report_on_file_awaits_review: () =>
    "A report on file waits for the adviser or holds an acceptance.",
  student_no_active_placement: () => "The student holds no active placement.",
  time_date_taken: () =>
    "This date already has a time record. Edit the existing record instead.",
  time_placement_completed: () =>
    "This placement is completed. Time records are read-only.",
  time_placement_ended: () =>
    "This placement has ended. Time records are read-only.",
  time_placement_inactive: () =>
    "Time entries need an active placement. Your placement is not active yet.",
  time_placement_not_deployed: () =>
    "Your placement is not active yet. Time records open after deployment is confirmed.",
  time_placement_paused: () =>
    "Your placement is paused. Time records are read-only until your adviser resumes it.",
  time_record_already_submitted: () =>
    "This time record is already submitted for adviser review.",
  time_record_locked: (context) => {
    if (context.status === "submitted") {
      return "This record is waiting for adviser review. It is locked while your adviser reviews it.";
    }

    if (context.status === "approved") {
      return "Your adviser approved this record. Approved records are locked. Ask your adviser for an authorized correction if a change is needed.";
    }

    if (context.status === "rejected") {
      return "Your adviser rejected this record. Ask your adviser before adding another record for this date.";
    }

    if (context.status === "voided") {
      return "This record was discarded. It cannot be edited or submitted.";
    }

    return "This time record is locked.";
  },
  war_before_start: (context) => {
    const raw = context.startDate ?? "";
    const [year = 0, month = 1, day = 1] = raw.split("-").map(Number);

    const names = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];

    return `Weekly reports open after your official start date on ${names[month - 1] ?? ""} ${day}, ${year}.`;
  },
  war_draft_signed_copy_on_file: () =>
    "A signed copy is on file. The draft stays in the history.",
  war_missing_start: () =>
    "Your official start date is not set yet. Ask your adviser to confirm the deployment start date.",
  war_no_placement: () =>
    "You do not have a placement yet. Weekly reports open when your placement is active.",
  war_placement_completed_or_ended: () =>
    "This placement is completed or ended. Weekly reports are no longer open for editing.",
  war_placement_not_active: () =>
    "This placement is not active. Weekly reports cannot be changed until it is active.",
  war_placement_not_deployed: () =>
    "Your placement is not active yet. Weekly reports open after your adviser confirms deployment.",
  war_placement_paused: () =>
    "Your placement is paused. Weekly reports stay read-only until your adviser resumes it.",
  war_report_locked: (context) =>
    context.status === "approved"
      ? "Your adviser already approved this report. Approved reports cannot be changed."
      : "This report is already waiting for adviser review. Your adviser returns it with feedback or approves it.",
  gated_progress: (context) => {
    const base =
      context.gate === "hours_target_missing"
        ? "The school has not confirmed the hours target for this program."
        : "The recorded hours do not reach the program target yet.";

    return context.recordedMinutes === undefined
      ? base
      : `${base} Recorded ${minutesLabel(context.recordedMinutes)}.`;
  },
};

const ojtRecordsNotFoundCopy: Record<OjtRecordsNotFoundReason, string> = {
  draft: "Draft not found.",
  journal_entry: "Journal entry not found.",
  note: "Note not found.",
  placement: "Placement not found.",
  placement_record: "Placement record not found.",
  report: "Report not found.",
  signed_report: "Signed report not found.",
  submission: "Submission not found.",
  time_record: "Time record not found.",
};

const ojtRecordsForbiddenCopy: Record<OjtRecordsForbiddenReason, string> = {
  action_not_allowed: "You do not have permission for this action.",
  ojt_records_student_only: "OJT records belong to the student account.",
  weekly_reports_student_only: "Weekly reports belong to the student account.",
};

const ojtRecordsDatabaseCopy: Record<OjtRecordsDatabaseReason, string> = {
  authorize: "Could not check permissions.",
  delete_draft: "Could not delete the draft.",
  delete_journal_entry: "Could not delete the journal entry.",
  delete_note: "Could not delete the note.",
  discard_time_record: "Could not discard the time record.",
  read_journal_entries: "Could not read the journal entries.",
  read_journal_notes: "Could not read the journal notes.",
  read_notes: "Could not read the notes.",
  read_ojt_records: "Could not read the OJT records.",
  read_placement: "Could not read the placement.",
  read_placement_records: "Could not read the placement records.",
  read_report_history: "Could not read the report history.",
  read_reports: "Could not read the reports.",
  read_signed_reports: "Could not read the signed reports.",
  read_time_records: "Could not read the time records.",
  read_weekly_report: "Could not read the weekly report.",
  read_weekly_reports: "Could not read the weekly reports.",
  save_draft: "Could not save the draft.",
  save_journal_entry: "Could not save the journal entry.",
  save_note: "Could not save the note.",
  save_report_decision: "Could not save the report decision.",
  save_report_draft: "Could not save the report draft.",
  save_time_record: "Could not save the time record.",
  submit_report: "Could not submit the report.",
  submit_signed_report: "Could not submit the signed report.",
  submit_time_record: "Could not submit the time record.",
};

interface OjtProblem {
  readonly field: string | undefined;
  readonly message: string;
  readonly reason: OjtRecordsValidationReason;
}

const ojtIssueCopy = (
  issue:
    | OjtRecordsValidationIssue
    | {
        field?: string;
        reason: OjtRecordsValidationReason;
        params?: Readonly<Record<string, number | string>>;
      }
) => ojtRecordsValidationCopy[issue.reason]({ params: issue.params });

const fieldErrorsFromProblems = (problems: readonly OjtProblem[]) => {
  const fieldErrors: Record<string, string> = {};

  for (const problem of problems) {
    if (
      problem.field !== undefined &&
      fieldErrors[problem.field] === undefined
    ) {
      fieldErrors[problem.field] = problem.message;
    }
  }

  return fieldErrors;
};

const placementFailureFromFieldErrors = (
  message: string,
  fieldErrors: Record<string, string>
) => {
  const failure: ModuleFailure = { code: "VALIDATION", message };

  if (Object.keys(fieldErrors).length === 0) {
    return failure;
  }

  return { ...failure, fieldErrors };
};

const warReportMessage = (issues: readonly OjtRecordsValidationIssue[]) => {
  const timeIssue = issues.find(
    (issue) =>
      issue.reason === "war_report_time_records_missing" ||
      issue.reason === "war_report_time_records_draft"
  );

  if (timeIssue !== undefined) {
    return ojtIssueCopy(timeIssue);
  }

  const fileIssue = issues.find(
    (issue) => issue.reason === "war_signed_pdf_invalid"
  );

  if (fileIssue !== undefined) {
    return ojtIssueCopy(fileIssue);
  }

  const hasAccomplishmentIssue = issues.some(
    (issue) =>
      issue.reason === "war_accomplishment_missing" ||
      issue.reason === "war_accomplishment_too_short"
  );

  if (hasAccomplishmentIssue) {
    return "Add meaningful accomplishments for every worked day before submitting.";
  }

  const acknowledgmentIssue = issues.find(
    (issue) => issue.reason === "war_acknowledgment_required"
  );

  if (acknowledgmentIssue !== undefined) {
    return ojtIssueCopy(acknowledgmentIssue);
  }

  return "Check the report before submitting.";
};

const ojtValidationFailure = (error: OjtRecordsValidationError) => {
  const problems: OjtProblem[] =
    error.issues === undefined
      ? [
          {
            field: error.field,
            message: ojtRecordsValidationCopy[error.reason]({
              params: error.params,
            }),
            reason: error.reason,
          },
        ]
      : error.issues.map((issue) => ({
          field: issue.field,
          message: ojtIssueCopy(issue),
          reason: issue.reason,
        }));

  if (error.reason === "war_report_invalid" && error.issues !== undefined) {
    return placementFailureFromFieldErrors(
      warReportMessage(error.issues),
      fieldErrorsFromProblems(problems)
    );
  }

  let message = problems[0]?.message ?? "";

  if (
    error.reason === "war_report_content_hash_changed" &&
    error.issues !== undefined
  ) {
    message = ojtRecordsValidationCopy[error.reason]({});
  }

  return placementFailureFromFieldErrors(
    message,
    fieldErrorsFromProblems(problems)
  );
};

const mapOjtRecordsFailure = (error: OjtRecordsError) => {
  switch (error._tag) {
    case "OjtRecordsValidationError": {
      return ojtValidationFailure(error);
    }

    case "OjtRecordsNotFoundError": {
      return {
        code: "NOT_FOUND",
        message: ojtRecordsNotFoundCopy[error.reason],
      };
    }

    case "OjtRecordsForbiddenError": {
      return {
        code: "FORBIDDEN",
        message: ojtRecordsForbiddenCopy[error.reason],
      };
    }

    case "OjtRecordsConflictError": {
      return {
        code: "CONFLICT",
        message: ojtRecordsConflictCopy[error.reason]({
          gate: error.gate,
          recordedMinutes: error.recordedMinutes,
          startDate: error.startDate,
          status: error.status,
        }),
      };
    }

    case "OjtRecordsDatabaseError": {
      return {
        code: "DATABASE",
        logCause: error.cause ?? error,
        message: ojtRecordsDatabaseCopy[error.reason],
      };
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

  if (isAcademicsError(cause)) {
    return mapAcademicsFailure(cause);
  }

  if (isRequirementsError(cause)) {
    return mapRequirementsFailure(cause);
  }

  if (isOrganizationsError(cause)) {
    return mapOrganizationsFailure(cause);
  }

  if (isPlacementError(cause)) {
    return mapPlacementFailure(cause);
  }

  if (isOjtRecordsError(cause)) {
    return mapOjtRecordsFailure(cause);
  }

  return null;
};
