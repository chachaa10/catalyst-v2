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
import { isOrganizationsError } from "@catalyst-v2/core/organizations";
import type {
  OrganizationsConflictReason,
  OrganizationsDatabaseReason,
  OrganizationsError,
  OrganizationsForbiddenReason,
  OrganizationsNotFoundReason,
  OrganizationsValidationReason,
} from "@catalyst-v2/core/organizations";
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

  return null;
};
