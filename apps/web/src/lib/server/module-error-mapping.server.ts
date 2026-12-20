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
import { isDocumentError } from "@catalyst-v2/core/documents";
import type {
  DocumentError,
  DocumentValidationReason,
  DocumentNotFoundReason,
  DocumentForbiddenReason,
  DocumentConflictReason,
  DocumentDatabaseReason,
} from "@catalyst-v2/core/documents";
import { isIdentityError } from "@catalyst-v2/core/identity";
import type {
  IdentityError,
  IdentityValidationError,
  IdentityValidationReason,
  IdentityNotFoundReason,
  IdentityForbiddenReason,
  IdentityConflictReason,
  IdentityDatabaseReason,
} from "@catalyst-v2/core/identity";
import { isInternshipError } from "@catalyst-v2/core/internships";
import type {
  InternshipError,
  InternshipValidationReason,
  InternshipNotFoundReason,
  InternshipForbiddenReason,
  InternshipConflictReason,
  InternshipDatabaseReason,
} from "@catalyst-v2/core/internships";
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
import { isReportingError } from "@catalyst-v2/core/reporting";
import type {
  ReportingError,
  ReportingValidationReason,
  ReportingNotFoundReason,
  ReportingForbiddenReason,
  ReportingConflictReason,
  ReportingDatabaseReason,
} from "@catalyst-v2/core/reporting";
import { isRequestError } from "@catalyst-v2/core/requests";
import type {
  RequestError,
  RequestFieldErrorReason,
  RequestValidationError,
  RequestValidationReason,
  RequestNotFoundReason,
  RequestForbiddenReason,
  RequestConflictReason,
  RequestDatabaseReason,
} from "@catalyst-v2/core/requests";
import { isStudentError } from "@catalyst-v2/core/students";
import type {
  ProfileFieldErrorReason,
  StudentError,
  StudentValidationReason,
  StudentNotFoundReason,
  StudentForbiddenReason,
  StudentConflictReason,
  StudentDatabaseReason,
} from "@catalyst-v2/core/students";
import { isVerificationError } from "@catalyst-v2/core/verification";
import type {
  VerificationError,
  VerificationValidationReason,
  VerificationNotFoundReason,
  VerificationForbiddenReason,
  VerificationConflictReason,
  VerificationDatabaseReason,
} from "@catalyst-v2/core/verification";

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

const moduleFailure = (code: ModuleFailure["code"], message: string) =>
  ({ code, message }) satisfies ModuleFailure;

const databaseFailure = (
  message: string,
  logCause: ModuleFailure["logCause"]
) => ({ code: "DATABASE", logCause, message }) satisfies ModuleFailure;

const validationFieldsFailure = (
  message: string,
  fieldErrors: Record<string, string>
) => ({ code: "VALIDATION", fieldErrors, message }) satisfies ModuleFailure;

const studentValidationCopy: Record<StudentValidationReason, string> = {
  choose_a_section_course: "Choose a section course.",
  choose_skills_from_the_catalog: "Choose skills from the catalog.",
  choose_the_program_the_student_studies:
    "Choose the program the student studies.",
  choose_the_request_type: "Choose the request type.",
  enter_8_digits_for_the_student_id: "Enter 8 digits for the student ID.",
  enter_a_valid_email: "Enter a valid email.",
  enter_the_details_use_10_characters_or_more:
    "Enter the details. Use 10 characters or more.",
  enter_the_first_name: "Enter the first name.",
  enter_the_surname: "Enter the surname.",
  keep_the_details_to_2000_characters: "Keep the details to 2000 characters.",
  select_at_least_one_student: "Select at least one student.",
  select_the_year_level: "Select the year level.",
  the_file_holds_no_row: "The file holds no row.",
  the_header_does_not_match_the_template:
    "The header does not match the template.",
  the_section_course_must_belong_to_the_program:
    "The section course must belong to the program.",
  the_section_year_must_match_the_student_year:
    "The section year must match the student year.",
  the_year_level_must_match_the_program_ojt_year:
    "The year level must match the program OJT year.",
};

const studentNotFoundCopy: Record<StudentNotFoundReason, string> = {
  student_not_found: "Student not found.",
  student_record_not_found: "Student record not found.",
  the_photo_is_not_available: "The photo is not available.",
};

const studentForbiddenCopy: Record<StudentForbiddenReason, string> = {
  action_not_allowed: "You do not have permission for this action.",
};

const studentConflictCopy: Record<StudentConflictReason, string> = {
  this_email_is_already_in_use: "This email is already in use.",
  this_email_or_student_id_is_already_in_use:
    "This email or student ID is already in use.",
  this_student_id_already_exists: "This student ID already exists.",
};

const studentDatabaseCopy: Record<StudentDatabaseReason, string> = {
  authorize: "Could not read the permissions.",
  could_not_create_the_accounts: "Could not create the accounts.",
  could_not_load_your_profile: "Could not load your profile.",
  could_not_read_the_form_options: "Could not read the form options.",
  could_not_read_the_image_limit: "Could not read the image limit.",
  could_not_read_the_placements: "Could not read the placements.",
  could_not_read_the_profile_photo: "Could not read the profile photo.",
  could_not_read_the_program: "Could not read the program.",
  could_not_read_the_requests: "Could not read the requests.",
  could_not_read_the_section_course: "Could not read the section course.",
  could_not_read_the_student: "Could not read the student.",
  could_not_read_the_students: "Could not read the students.",
  could_not_remove_the_profile_photo: "Could not remove the profile photo.",
  could_not_save_the_correction_request:
    "Could not save the correction request.",
  could_not_save_the_import_rows: "Could not save the import rows.",
  could_not_save_the_profile_photo: "Could not save the profile photo.",
  could_not_save_the_request: "Could not save the request.",
  could_not_save_the_student: "Could not save the student.",
  could_not_save_your_personal_information:
    "Could not save your personal information.",
  could_not_save_your_skills: "Could not save your skills.",
  record_sensitive_read: "Could not write the audit row.",
};

const studentProfileFieldCopy: Record<ProfileFieldErrorReason, string> = {
  bytes_mismatch: "The file bytes do not match the declared type or size.",
  choose_50_skills_or_fewer: "Choose 50 skills or fewer.",
  choose_jpeg_or_png: "Choose a JPEG or PNG image.",
  choose_skills_from_catalog: "Choose skills from the catalog.",
  email_required: "Email. Enter an email address.",
  enter_8_digits_student_id: "Enter 8 digits for the student ID.",
  enter_email_address: "Enter an email address.",
  enter_given_name: "Enter the given name.",
  enter_phone_number: "Enter your phone number.",
  enter_surname: "Enter the surname.",
  enter_valid_birthday: "Enter a valid birthday in YYYY-MM-DD format.",
  enter_valid_email_address: "Enter a valid email address.",
  enter_valid_phone_number: "Enter a valid phone number. Use 7 to 15 digits.",
  file_empty: "The file is empty.",
  given_name_required: "Given name. Enter the given name.",
  image_too_large: "The image is too large.",
  keep_address_short: "Keep the address to 400 characters or fewer.",
  keep_bio_short: "Keep the bio to 500 characters or fewer.",
  keep_extension_name_short:
    "Keep the extension name to 30 characters or fewer.",
  keep_gender_short: "Keep the gender to 50 characters or fewer.",
  keep_given_name_short: "Keep the given name to 100 characters or fewer.",
  keep_middle_name_short: "Keep the middle name to 100 characters or fewer.",
  keep_postal_code_short: "Keep the postal code to 10 characters or fewer.",
  keep_preferred_locations_short:
    "Keep preferred locations to 300 characters or fewer.",
  keep_reason_to_1000_characters_or_fewer:
    "Keep the reason to 1000 characters or fewer.",
  keep_surname_short: "Keep the surname to 100 characters or fewer.",
  no_change_with_reason:
    "Change at least one protected field and give a reason.",
  phone_number_required_onboarding:
    "Enter your phone number before finishing onboarding.",
  reason_too_short: "Give at least 10 characters for the reason.",
  student_id_required: "Student ID. Enter 8 digits for the student ID.",
  surname_required: "Surname. Enter the surname.",
  upload_jpeg_or_png: "Upload a JPEG or PNG image.",
  upload_key_invalid: "The upload does not hold a valid file key.",
};

const imageMegabyteLabel = (bytes: number) => {
  const value = Math.round((bytes / (1024 * 1024)) * 10) / 10;

  return Number.isInteger(value) ? String(value) : value.toFixed(1);
};

const profileFieldErrorCopy = (
  error: Extract<StudentError, { readonly _tag: "ProfileValidationError" }>
) =>
  Object.fromEntries(
    Object.entries(error.fieldErrors).map(([field, reason]) => [
      field,
      reason === "image_too_large"
        ? `The image is larger than ${imageMegabyteLabel(error.photoMaxBytes ?? 2 * 1024 * 1024)} MB.`
        : studentProfileFieldCopy[reason],
    ])
  );

const requestFieldCopy: Record<RequestFieldErrorReason, string> = {
  acknowledgment_required:
    "Confirm that you understand the request does not change your placement until your adviser records a decision.",
  cancellation_after_deployment:
    "Cancellation is not available after deployment. Use termination or transfer.",
  choose_company_from_records: "Choose a company from your placement records.",
  choose_placement_company: "Choose your placement company.",
  choose_placement_request_type: "Choose a placement request type.",
  choose_reason_category: "Choose the reason category that fits this request.",
  choose_replacement_readiness: "Choose your replacement readiness.",
  choose_valid_reason_category: "Choose a valid reason category.",
  choose_valid_replacement_readiness: "Choose a valid replacement readiness.",
  concern_acknowledgment_required:
    "Confirm that you understand who can see this concern.",
  details_too_long: "Keep the details to 4000 characters or fewer.",
  details_too_short: "Describe the concern in at least 20 characters.",
  effective_date_past: "Choose today or a later date.",
  invalid_effective_date: "Enter a valid date in YYYY-MM-DD format.",
  keep_explanation_too_long:
    "Keep the explanation to 1000 characters or fewer.",
  placement_request_type_unavailable:
    "That placement request type is not available for your placement now.",
  reason_too_long: "Keep the explanation to 1000 characters or fewer.",
  reason_too_short: "Give at least 15 characters to explain the request.",
  subject_too_long: "Keep the subject to 200 characters or fewer.",
  subject_too_short: "Enter a concern subject of at least 5 characters.",
  termination_before_deployment:
    "Termination is not available before deployment. Use cancellation or transfer.",
};

const allFieldErrorCopy = new Map<string, string>(
  Object.entries({
    ...studentProfileFieldCopy,
    ...requestFieldCopy,
  })
);

const requestFieldErrorCopy = (error: RequestValidationError) =>
  Object.fromEntries(
    Object.entries(error.fieldErrors).map(([field, reason]) => [
      field,
      allFieldErrorCopy.get(reason) ?? "Check the request and try again.",
    ])
  );

const mapStudentFailure = (error: StudentError) => {
  switch (error._tag) {
    case "ProfileValidationError": {
      const fieldErrors = profileFieldErrorCopy(error);

      const message =
        Object.values(fieldErrors)[0] ?? "Check the profile and try again.";

      return validationFieldsFailure(message, fieldErrors);
    }

    case "StudentValidationError": {
      return moduleFailure("VALIDATION", studentValidationCopy[error.reason]);
    }

    case "StudentNotFoundError": {
      return moduleFailure("NOT_FOUND", studentNotFoundCopy[error.reason]);
    }

    case "StudentForbiddenError": {
      return moduleFailure("FORBIDDEN", studentForbiddenCopy[error.reason]);
    }

    case "StudentConflictError": {
      return moduleFailure("CONFLICT", studentConflictCopy[error.reason]);
    }

    case "StudentDatabaseError": {
      return databaseFailure(
        studentDatabaseCopy[error.reason],
        error.cause ?? error
      );
    }

    default: {
      return unreachable(error);
    }
  }
};

const internshipValidationCopy: Record<InternshipValidationReason, string> = {
  choose_the_company_for_the_posting: "Choose the company for the posting.",
  choose_the_program_for_the_posting: "Choose the program for the posting.",
  enter_500_slots_or_fewer: "Enter 500 slots or fewer.",
  enter_a_search_name_with_100_characters_or_fewer:
    "Enter a search name with 100 characters or fewer.",
  enter_a_valid_date: "Enter a valid date.",
  enter_one_slot_or_more: "Enter one slot or more.",
  enter_the_work_location: "Enter the work location.",
  sign_in_to_save_bookmarks: "Sign in to save bookmarks.",
  sign_in_to_save_searches: "Sign in to save searches.",
  sign_in_to_update_searches: "Sign in to update searches.",
  the_account_holds_no_company_scope: "The account holds no company scope.",
  the_account_is_invalid: "The account is invalid.",
  the_deadline_must_fall_before_the_start_date:
    "The deadline must fall before the start date.",
  the_description_needs_20_characters_or_more:
    "The description needs 20 characters or more.",
  the_end_date_must_follow_the_start_date:
    "The end date must follow the start date.",
  the_title_needs_3_characters_or_more: "The title needs 3 characters or more.",
  write_a_reason_with_5_characters_or_more:
    "Write a reason with 5 characters or more.",
};

const internshipNotFoundCopy: Record<InternshipNotFoundReason, string> = {
  company_not_found: "Company not found.",
  posting_not_found: "Posting not found.",
  saved_search_not_found: "Saved search not found.",
};

const internshipForbiddenCopy: Record<InternshipForbiddenReason, string> = {
  action_not_allowed: "You do not have permission for this action.",
  company_review_missing:
    "The Company Manager has not seen the company registration evidence.",
  company_review_open:
    "The Company Manager is still reviewing the company registration.",
  company_review_rejected:
    "The Company Manager rejected the company registration. Correct the evidence.",
  company_review_returned:
    "The Company Manager returned the company registration. Correct the evidence.",
  company_suspended: "The school suspended recruitment for this company.",
  internship_discovery_belongs_to_the_student_account:
    "Internship discovery belongs to the student account.",
  membership_inactive:
    "An active company membership is needed to act for the company.",
  recruitment_not_allowed: "Recruitment is not allowed.",
  representative_review_missing:
    "The Company Manager has not seen this representative's authority.",
  representative_review_open:
    "The Company Manager is still reviewing this representative's authority.",
  representative_review_rejected:
    "The Company Manager rejected this representative's authority.",
  representative_review_returned:
    "The Company Manager returned this representative's authority. Correct the evidence.",
  the_posting_belongs_to_another_company:
    "The posting belongs to another company.",
};

const internshipConflictCopy: Record<InternshipConflictReason, string> = {
  a_closed_posting_does_not_change: "A closed posting does not change.",
  a_posting_reopens_before_its_deadline_while_the_term_is_active:
    "A posting reopens before its deadline while the term is active.",
  close_the_posting_and_open_a_new_one_after_the_first_application:
    "Close the posting and open a new one after the first application.",
  deadline_passed: "The deadline has passed.",
  free_slot_missing: "The posting holds no free slot.",
  not_a_draft: "The posting is not a draft.",
  only_a_published_posting_closes: "Only a published posting closes.",
  term_not_active: "The term takes no new posting.",
  the_posting_is_not_a_draft_with_a_free_slot_and_a_future_deadline:
    "The posting is not a draft with a free slot and a future deadline.",
  the_slots_cannot_fall_below_the_filled_slots:
    "The slots cannot fall below the filled slots.",
};

const internshipDatabaseCopy: Record<InternshipDatabaseReason, string> = {
  authorize: "Could not read the permissions.",
  could_not_close_the_posting: "Could not close the posting.",
  could_not_create_the_posting: "Could not create the posting.",
  could_not_delete_the_search: "Could not delete the search.",
  could_not_publish_the_posting: "Could not publish the posting.",
  could_not_read_the_companies: "Could not read the companies.",
  could_not_read_the_company: "Could not read the company.",
  could_not_read_the_internship_postings:
    "Could not read the internship postings.",
  could_not_read_the_posting: "Could not read the posting.",
  could_not_read_the_postings: "Could not read the postings.",
  could_not_read_the_programs: "Could not read the programs.",
  could_not_read_your_profile_details: "Could not read your profile details.",
  could_not_read_your_saved_bookmarks: "Could not read your saved bookmarks.",
  could_not_read_your_saved_searches: "Could not read your saved searches.",
  could_not_remove_the_bookmark: "Could not remove the bookmark.",
  could_not_reopen_the_posting: "Could not reopen the posting.",
  could_not_save_the_bookmark: "Could not save the bookmark.",
  could_not_save_the_posting: "Could not save the posting.",
  could_not_save_the_search: "Could not save the search.",
  could_not_update_the_search: "Could not update the search.",
  read_clearance: "Could not read the clearance.",
};

const mapInternshipFailure = (error: InternshipError) => {
  switch (error._tag) {
    case "InternshipValidationError": {
      return moduleFailure(
        "VALIDATION",
        internshipValidationCopy[error.reason]
      );
    }

    case "InternshipNotFoundError": {
      return moduleFailure("NOT_FOUND", internshipNotFoundCopy[error.reason]);
    }

    case "InternshipForbiddenError": {
      return moduleFailure("FORBIDDEN", internshipForbiddenCopy[error.reason]);
    }

    case "InternshipConflictError": {
      return moduleFailure("CONFLICT", internshipConflictCopy[error.reason]);
    }

    case "InternshipDatabaseError": {
      return databaseFailure(
        internshipDatabaseCopy[error.reason],
        error.cause ?? error
      );
    }

    default: {
      return unreachable(error);
    }
  }
};

const documentValidationCopy: Record<DocumentValidationReason, string> = {
  bytes_mismatch: "The file bytes do not match the declared type or size.",
  file_empty: "The file is empty.",
  file_too_large: "The file is larger than 10 MB.",
  file_type_pdf: "Upload a PDF file.",
  file_type_scan: "Upload a PDF, JPG, or PNG file.",
  upload_key_invalid: "The upload does not hold a valid file key.",
  upload_name_missing: "The upload does not hold a file name.",
};

const documentNotFoundCopy: Record<DocumentNotFoundReason, string> = {
  file: "File not found.",
  student_record: "Student record not found.",
};

const documentForbiddenCopy: Record<DocumentForbiddenReason, string> = {
  action_not_allowed: "You do not have permission for this action.",
  file_scope: "The file belongs to another record.",
  upload_scope: "You cannot upload files for this record.",
};

const documentConflictCopy: Record<DocumentConflictReason, string> = {
  file_not_ready: "The file is not ready for a download.",
};

const documentDatabaseCopy: Record<DocumentDatabaseReason, string> = {
  authorize: "Could not read the permissions.",
  check_file: "Could not check the file.",
  check_upload_scope: "Could not check the upload scope.",
  load_documents: "Could not load your documents.",
  read_file: "Could not read the file.",
  record_file: "Could not record the file.",
  save_library_file: "Could not save the document.",
};

const mapDocumentFailure = (error: DocumentError) => {
  switch (error._tag) {
    case "DocumentValidationError": {
      return moduleFailure("VALIDATION", documentValidationCopy[error.reason]);
    }

    case "DocumentNotFoundError": {
      return moduleFailure("NOT_FOUND", documentNotFoundCopy[error.reason]);
    }

    case "DocumentForbiddenError": {
      return moduleFailure("FORBIDDEN", documentForbiddenCopy[error.reason]);
    }

    case "DocumentConflictError": {
      return moduleFailure("CONFLICT", documentConflictCopy[error.reason]);
    }

    case "DocumentDatabaseError": {
      return databaseFailure(
        documentDatabaseCopy[error.reason],
        error.cause ?? error
      );
    }

    default: {
      return unreachable(error);
    }
  }
};

const reportingValidationCopy: Record<ReportingValidationReason, string> = {
  add_at_least_10_characters_of_detail: "Add at least 10 characters of detail.",
  add_at_least_10_characters_of_reason: "Add at least 10 characters of reason.",
  choose_a_placement_state:
    "Choose one of the placement states: active, completed, ended.",
  choose_a_request_type: "Choose a request type.",
  choose_approve_or_reject: "Choose approve or reject.",
  keep_the_action_taken_to_200_characters:
    "Keep the action taken to 200 characters.",
  keep_the_detail_to_2000_characters: "Keep the detail to 2000 characters.",
  keep_the_reason_to_500_characters: "Keep the reason to 500 characters.",
  state_the_action_taken: "State the action taken.",
};

const reportingNotFoundCopy: Record<ReportingNotFoundReason, string> = {
  archived_record_not_found: "Archived record not found.",
  data_request_not_found: "Data request not found.",
  report_not_found: "Report not found.",
  student_record_not_found: "Student record not found.",
};

const reportingForbiddenCopy: Record<ReportingForbiddenReason, string> = {
  action_not_allowed: "You do not have permission for this action.",
  the_ojt_totals_belong_to_the_admin_report:
    "The OJT totals belong to the Admin report.",
};

const reportingConflictCopy: Record<ReportingConflictReason, string> = {
  the_request_already_has_a_decision: "The request already has a decision.",
};

const reportingDatabaseCopy: Record<ReportingDatabaseReason, string> = {
  archive_audit: "Could not archive the audit rows.",
  authorize: "Could not read the permissions.",
  could_not_archive_the_placements: "Could not archive the placements.",
  could_not_decide_the_data_request: "Could not decide the data request.",
  could_not_read_the_admin_global_report:
    "Could not read the admin global report.",
  could_not_read_the_admin_queue: "Could not read the admin queue.",
  could_not_read_the_archive: "Could not read the archive.",
  could_not_read_the_archived_record: "Could not read the archived record.",
  could_not_read_the_closed_term: "Could not read the closed term.",
  could_not_read_the_compliance_report: "Could not read the compliance report.",
  could_not_read_the_data_requests: "Could not read the data requests.",
  could_not_read_the_engagement_report: "Could not read the engagement report.",
  could_not_read_the_ojt_totals: "Could not read the OJT totals.",
  could_not_read_the_progress_report: "Could not read the progress report.",
  could_not_read_the_workload_report: "Could not read the workload report.",
  could_not_submit_the_data_request: "Could not submit the data request.",
  read_notices: "Could not read the notices.",
  record_audit: "Could not write the audit row.",
  record_sensitive_read: "Could not write the audit row.",
};

const mapReportingFailure = (error: ReportingError) => {
  switch (error._tag) {
    case "ReportingValidationError": {
      return moduleFailure("VALIDATION", reportingValidationCopy[error.reason]);
    }

    case "ReportingNotFoundError": {
      return moduleFailure("NOT_FOUND", reportingNotFoundCopy[error.reason]);
    }

    case "ReportingForbiddenError": {
      return moduleFailure("FORBIDDEN", reportingForbiddenCopy[error.reason]);
    }

    case "ReportingConflictError": {
      return moduleFailure("CONFLICT", reportingConflictCopy[error.reason]);
    }

    case "ReportingDatabaseError": {
      return databaseFailure(
        reportingDatabaseCopy[error.reason],
        error.cause ?? error
      );
    }

    default: {
      return unreachable(error);
    }
  }
};

const requestValidationCopy: Record<RequestValidationReason, string> = {
  a_concern_can_be_submitted_when_you_have_a_placement_company_on_record_contact_the_ojt_office:
    "A concern can be submitted when you have a placement company on record. Contact the OJT office.",
  check_the_request_and_try_again: "Check the request and try again.",
  choose_a_company_from_your_placement_records:
    "Choose a company from your placement records.",
  the_placement_record_is_missing: "The placement record is missing.",
  the_student_record_is_missing: "The student record is missing.",
  you_do_not_have_a_current_placement_to_change_contact_your_adviser_or_the_ojt_of:
    "You do not have a current placement to change. Contact your adviser or the OJT office.",
};

const requestNotFoundCopy: Record<RequestNotFoundReason, string> = {
  student_record_not_found: "Student record not found.",
  the_concern_is_not_available: "The concern is not available.",
  the_request_is_not_available: "The request is not available.",
};

const requestForbiddenCopy: Record<RequestForbiddenReason, string> = {
  action_not_allowed: "You do not have permission for this action.",
  this_area_belongs_to_the_student_account:
    "This area belongs to the student account.",
};

const requestConflictCopy: Record<RequestConflictReason, string> = {
  concerns_cannot_be_withdrawn_in_this_portal_yet:
    "Concerns cannot be withdrawn in this portal yet. Contact the OJT office or your adviser.",
  concerns_cannot_be_withdrawn_in_this_portal_yet_contact_the_ojt_office_or_your_a:
    "Concerns cannot be withdrawn in this portal yet. Contact the OJT office or your adviser.",
  privacy_requests_cannot_be_withdrawn_here:
    "Privacy requests cannot be withdrawn here. Contact the Data Protection office.",
  privacy_requests_cannot_be_withdrawn_here_contact_the_data_protection_office:
    "Privacy requests cannot be withdrawn here. Contact the Data Protection office.",
  request_already_final: "A final decision cannot be withdrawn.",
  that_request_type_is_not_available_for_your_placement_now:
    "That request type is not available for your placement now.",
  you_already_have_a_pending_request_of_this_type_with_the_same_explanation:
    "You already have a pending request of this type with the same explanation.",
  your_placement_is_not_available_for_this_request:
    "Your placement is not available for this request.",
};

const requestDatabaseCopy: Record<RequestDatabaseReason, string> = {
  authorize: "Could not read the permissions.",
  could_not_load_the_request_options: "Could not load the request options.",
  could_not_read_the_clearance: "Could not read the clearance.",
  could_not_read_the_concern: "Could not read the concern.",
  could_not_read_the_request: "Could not read the request.",
  could_not_read_your_account_record: "Could not read your account record.",
  could_not_read_your_placement: "Could not read your placement.",
  could_not_read_your_requests: "Could not read your requests.",
  could_not_submit_the_concern: "Could not submit the concern.",
  could_not_submit_the_correction_request:
    "Could not submit the correction request.",
  could_not_submit_the_placement_request:
    "Could not submit the placement request.",
  could_not_withdraw_the_request: "Could not withdraw the request.",
};

const mapRequestFailure = (error: RequestError) => {
  switch (error._tag) {
    case "RequestInputValidationError": {
      return moduleFailure("VALIDATION", requestValidationCopy[error.reason]);
    }

    case "RequestValidationError": {
      const fieldErrors = requestFieldErrorCopy(error);

      const message =
        Object.values(fieldErrors)[0] ?? "Check the request and try again.";

      return validationFieldsFailure(message, fieldErrors);
    }

    case "RequestNotFoundError": {
      return moduleFailure("NOT_FOUND", requestNotFoundCopy[error.reason]);
    }

    case "RequestForbiddenError": {
      return moduleFailure("FORBIDDEN", requestForbiddenCopy[error.reason]);
    }

    case "RequestConflictError": {
      return moduleFailure("CONFLICT", requestConflictCopy[error.reason]);
    }

    case "RequestDatabaseError": {
      return databaseFailure(
        requestDatabaseCopy[error.reason],
        error.cause ?? error
      );
    }

    default: {
      return unreachable(error);
    }
  }
};

const verificationValidationCopy: Record<VerificationValidationReason, string> =
  {
    attach_at_least_one_evidence_file: "Attach at least one evidence file.",
    attach_only_your_own_evidence_files: "Attach only your own evidence files.",
    attach_too_many_evidence_files: "Attach 5 files or fewer.",
    choose_an_company_manager: "Choose an company_manager.",
    choose_an_company_manager_account: "Choose an company_manager account.",
    choose_the_evidence_files_again: "Choose the evidence files again.",
    missing_revision:
      "Reload the request. The decision needs the copy that waits for a check.",
    the_account_holds_no_company_scope: "The account holds no company scope.",
    the_case_already_holds_this_company_manager:
      "The case already holds this company_manager.",
    the_reason_is_needed: "The reason is needed.",
    the_reviewer_account_is_invalid: "The reviewer account is invalid.",
    the_submitting_account_is_invalid: "The submitting account is invalid.",
    write_a_reason_with_5_characters_or_more:
      "Write a reason with 5 characters or more.",
  };

const verificationNotFoundCopy: Record<VerificationNotFoundReason, string> = {
  case_not_found: "Case not found.",
  company_not_found: "Company not found.",
  review_request_not_found: "Review request not found.",
  the_evidence_file_is_not_available: "The evidence file is not available.",
  the_review_request_is_not_available: "The review request is not available.",
};

const verificationForbiddenCopy: Record<VerificationForbiddenReason, string> = {
  action_not_allowed: "You do not have permission for this action.",
  company_review_missing:
    "The Company Manager has not seen the company registration evidence.",
  company_review_open:
    "The Company Manager is still reviewing the company registration.",
  company_review_rejected:
    "The Company Manager rejected the company registration. Correct the evidence.",
  company_review_returned:
    "The Company Manager returned the company registration. Correct the evidence.",
  company_suspended: "The school suspended recruitment for this company.",
  membership_inactive:
    "An active company membership is needed to act for the company.",
  only_a_company_manager_can_claim_a_request:
    "Only a Company Manager can claim a request.",
  only_a_company_manager_can_decide_a_request:
    "Only a Company Manager can decide a request.",
  only_a_company_manager_can_declare_a_conflict:
    "Only a Company Manager can declare a conflict.",
  only_an_admin_can_assign_a_request: "Only an Admin can assign a request.",
  only_the_company_manager_can_read_the_review_evidence:
    "Only the Company Manager can read the review evidence.",
  recruitment_is_not_allowed: "Recruitment is not allowed.",
  recruitment_not_allowed: "Recruitment is not allowed.",
  representative_review_missing:
    "The Company Manager has not seen this representative's authority.",
  representative_review_open:
    "The Company Manager is still reviewing this representative's authority.",
  representative_review_rejected:
    "The Company Manager rejected this representative's authority.",
  representative_review_returned:
    "The Company Manager returned this representative's authority. Correct the evidence.",
};

const verificationConflictCopy: Record<VerificationConflictReason, string> = {
  an_active_company_membership_is_needed_to_act_for_the_company:
    "An active company membership is needed to act for the company.",
  the_case_is_not_rejected: "The case is not rejected.",
  the_case_is_not_submitted: "The case is not submitted.",
  the_request_covers_another_representative:
    "The request covers another representative.",
  the_request_holds_another_copy_reload_the_request_before_you_decide:
    "The request holds another copy. Reload the request before you decide.",
  this_request_holds_a_decision_reload_the_request_to_read_the_check:
    "This request holds a decision. Reload the request to read the check.",
};

const verificationDatabaseCopy: Record<VerificationDatabaseReason, string> = {
  authorize: "Could not read the permissions.",
  could_not_assign_the_case: "Could not assign the case.",
  could_not_assign_the_request: "Could not assign the request.",
  could_not_claim_the_request: "Could not claim the request.",
  could_not_close_the_cases: "Could not close the cases.",
  could_not_decide_the_request: "Could not decide the request.",
  could_not_declare_the_conflict: "Could not declare the conflict.",
  could_not_read_cases: "Could not read cases.",
  could_not_read_the_case: "Could not read the case.",
  could_not_read_the_clearance: "Could not read the clearance.",
  could_not_read_the_company_manager_accounts:
    "Could not read the company_manager accounts.",
  could_not_read_the_evidence_file: "Could not read the evidence file.",
  could_not_read_the_request: "Could not read the request.",
  could_not_read_the_requests: "Could not read the requests.",
  could_not_read_the_review_request: "Could not read the review request.",
  could_not_reassign_the_case: "Could not reassign the case.",
  could_not_reopen_the_case: "Could not reopen the case.",
  could_not_submit_the_evidence: "Could not submit the evidence.",
};

const mapVerificationFailure = (error: VerificationError) => {
  switch (error._tag) {
    case "VerificationValidationError": {
      return moduleFailure(
        "VALIDATION",
        verificationValidationCopy[error.reason]
      );
    }

    case "VerificationNotFoundError": {
      return moduleFailure("NOT_FOUND", verificationNotFoundCopy[error.reason]);
    }

    case "VerificationForbiddenError": {
      return moduleFailure(
        "FORBIDDEN",
        verificationForbiddenCopy[error.reason]
      );
    }

    case "VerificationConflictError": {
      return moduleFailure("CONFLICT", verificationConflictCopy[error.reason]);
    }

    case "VerificationDatabaseError": {
      return databaseFailure(
        verificationDatabaseCopy[error.reason],
        error.cause ?? error
      );
    }

    default: {
      return unreachable(error);
    }
  }
};

const identityValidationCopy: Record<IdentityValidationReason, string> = {
  choose_a_session_to_sign_out: "Choose a session to sign out.",
  choose_an_adviser_company_manager_or_admin_role:
    "Choose an adviser, company manager, or admin role.",
  enter_a_valid_email: "Enter a valid email.",
  enter_the_name: "Enter the name.",
  global_scope_does_not_take_a_scope_id:
    "Global scope does not take a scope id.",
  keep_the_reason_to_500_characters: "Keep the reason to 500 characters.",
  role_scope_invalid: "This role cannot use that scope.",
  sign_in_again_to_manage_your_sessions:
    "Sign in again to manage your sessions.",
  the_reason_is_needed_use_10_characters_or_more:
    "The reason is needed. Use 10 characters or more.",
  the_save_would_lock_out_every_admin: "The save would lock out every admin.",
  this_scope_needs_a_scope_id: "This scope needs a scope id.",
  unknown_action: "Unknown action.",
  unknown_resource: "Unknown resource.",
  use_sign_out_to_end_the_current_session_this_session_cannot_be_signed_out_here:
    "Use Sign out to end the current session. This session cannot be signed out here.",
  you_cannot_change_your_own_account: "You cannot change your own account.",
};

const identityNotFoundCopy: Record<IdentityNotFoundReason, string> = {
  account_not_found: "Account not found.",
  that_session_is_no_longer_active: "That session is no longer active.",
  user_not_found: "User not found.",
};

const identityForbiddenCopy: Record<IdentityForbiddenReason, string> = {
  action_not_allowed: "You do not have permission for this action.",
  only_an_admin_can_assign_roles: "Only an admin can assign roles.",
  you_do_not_have_permission_for_this_action:
    "You do not have permission for this action.",
};

const identityConflictCopy: Record<IdentityConflictReason, string> = {
  an_account_with_this_email_already_exists:
    "An account with this email already exists.",
  an_invitation_for_this_email_already_waits:
    "An invitation for this email already waits.",
  terms_changed: "The Terms changed. Read the current Terms.",
  this_account_is_already_active: "This account is already active.",
  this_account_is_already_deactivated: "This account is already deactivated.",
  this_role_is_already_active: "This role is already active.",
  two_active_admins_already_exist: "Two active admins already exist.",
  you_cannot_deactivate_the_last_active_admin:
    "You cannot deactivate the last active admin.",
};

const identityDatabaseCopy: Record<IdentityDatabaseReason, string> = {
  authorize: "Could not read the permissions.",
  could_not_assign_the_role: "Could not assign the role.",
  could_not_change_the_account: "Could not change the account.",
  could_not_count_the_admins: "Could not count the admins.",
  could_not_create_the_invitation: "Could not create the invitation.",
  could_not_publish_the_permissions: "Could not publish the permissions.",
  could_not_read_the_account: "Could not read the account.",
  could_not_read_the_account_security: "Could not read the account security.",
  could_not_read_the_permissions: "Could not read the permissions.",
  could_not_read_the_role_assignment: "Could not read the role assignment.",
  could_not_read_the_role_grant: "Could not read the role grant.",
  could_not_read_the_staff_account_state:
    "Could not read the staff account state.",
  could_not_read_the_staff_accounts: "Could not read the staff accounts.",
  could_not_read_the_terms: "Could not read the Terms.",
  could_not_read_the_user: "Could not read the user.",
  could_not_record_terms_acceptance: "Could not record Terms acceptance.",
  could_not_save_the_permissions: "Could not save the permissions.",
  could_not_sign_out_the_other_sessions:
    "Could not sign out the other sessions.",
  could_not_sign_out_the_session: "Could not sign out the session.",
  could_not_write_the_denial_row: "Could not write the denial row.",
};

const identityValidationMessage = (error: IdentityValidationError) => {
  switch (error.reason) {
    case "unknown_resource": {
      return `Unknown resource ${error.detail ?? ""}.`;
    }

    case "unknown_action": {
      return `Unknown action ${error.detail ?? ""}.`;
    }

    case "role_scope_invalid": {
      return `${error.role ?? ""} cannot use ${error.scopeType ?? ""} scope.`;
    }

    case "choose_a_session_to_sign_out":
    case "choose_an_adviser_company_manager_or_admin_role":
    case "enter_a_valid_email":
    case "enter_the_name":
    case "global_scope_does_not_take_a_scope_id":
    case "keep_the_reason_to_500_characters":
    case "sign_in_again_to_manage_your_sessions":
    case "the_reason_is_needed_use_10_characters_or_more":
    case "the_save_would_lock_out_every_admin":
    case "this_scope_needs_a_scope_id":
    case "use_sign_out_to_end_the_current_session_this_session_cannot_be_signed_out_here":
    case "you_cannot_change_your_own_account": {
      return identityValidationCopy[error.reason];
    }

    default: {
      return identityValidationCopy[error.reason];
    }
  }
};

const mapIdentityFailure = (error: IdentityError) => {
  switch (error._tag) {
    case "IdentityValidationError": {
      return moduleFailure("VALIDATION", identityValidationMessage(error));
    }

    case "IdentityNotFoundError": {
      return moduleFailure("NOT_FOUND", identityNotFoundCopy[error.reason]);
    }

    case "IdentityForbiddenError": {
      return moduleFailure("FORBIDDEN", identityForbiddenCopy[error.reason]);
    }

    case "IdentityConflictError": {
      return moduleFailure("CONFLICT", identityConflictCopy[error.reason]);
    }

    case "IdentityDatabaseError": {
      return databaseFailure(
        identityDatabaseCopy[error.reason],
        error.cause ?? error
      );
    }

    default: {
      return unreachable(error);
    }
  }
};

const mapModuleFailureImpl = (cause: unknown) => {
  if (isApplicationError(cause)) {
    return mapApplicationFailure(cause);
  }

  if (isNotificationError(cause)) {
    return mapNotificationFailure(cause);
  }

  if (isStudentError(cause)) {
    return mapStudentFailure(cause);
  }

  if (isInternshipError(cause)) {
    return mapInternshipFailure(cause);
  }

  if (isDocumentError(cause)) {
    return mapDocumentFailure(cause);
  }

  if (isReportingError(cause)) {
    return mapReportingFailure(cause);
  }

  if (isRequestError(cause)) {
    return mapRequestFailure(cause);
  }

  if (isVerificationError(cause)) {
    return mapVerificationFailure(cause);
  }

  if (isIdentityError(cause)) {
    return mapIdentityFailure(cause);
  }

  return null;
};

export const mapModuleFailure: (cause: unknown) => ModuleFailure | null =
  mapModuleFailureImpl;
