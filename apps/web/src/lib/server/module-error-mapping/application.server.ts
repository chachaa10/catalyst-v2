import type {
  ApplicationConflictError,
  ApplicationConflictReason,
  ApplicationDatabaseReason,
  ApplicationError,
  ApplicationForbiddenReason,
  ApplicationNotFoundReason,
  ApplicationValidationReason,
} from "@catalyst-v2/core/applications";
import type {
  AuditDatabaseReason,
  AuditError,
  AuditForbiddenReason,
} from "@catalyst-v2/core/audit";
import type {
  IdentityConflictReason,
  IdentityDatabaseReason,
  IdentityError,
  IdentityForbiddenReason,
  IdentityNotFoundReason,
  IdentityValidationReason,
} from "@catalyst-v2/core/identity";
import type {
  NotificationConflictReason,
  NotificationDatabaseReason,
  NotificationError,
  NotificationForbiddenReason,
  NotificationNotFoundReason,
  NotificationUnavailableError,
  NotificationValidationReason,
} from "@catalyst-v2/core/notifications";

import {
  databaseFailure,
  moduleFailure,
  unreachable,
  validationFailure,
} from "./shared.server.js";
import type { ModuleFailure } from "./shared.server.js";

const applicationValidationCopy: Record<
  ApplicationValidationReason,
  { readonly field?: string; readonly message: string }
> = {
  application_compare_limit: {
    field: "applicationIds",
    message: "Choose up to 3 candidates to compare.",
  },
  application_compare_unavailable: {
    field: "applicationIds",
    message: "One of the selected applications is not available to compare.",
  },
  branch_required: {
    field: "branchId",
    message: "Choose an accepting workplace for this application.",
  },
  bulk_review_empty: {
    message: "Choose at least one application for a bulk decision.",
  },
  bulk_review_status_invalid: {
    field: "status",
    message: "Choose a bulk review action.",
  },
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
    message: "Enter a future interview time.",
  },
  interview_duration_invalid: {
    field: "durationMinutes",
    message: "Choose an interview duration from 5 to 480 minutes.",
  },
  interview_title_too_long: {
    field: "title",
    message: "Keep the interview title to 160 characters or fewer.",
  },
  interview_instructions_too_long: {
    field: "instructions",
    message: "Keep the interview instructions to 2000 characters or fewer.",
  },
  interview_mode_detail_invalid: {
    field: "location",
    message:
      "Keep the interview details short and valid for the selected mode.",
  },
  interview_attendance_outcome_invalid: {
    field: "outcome",
    message: "Choose completed or absent.",
  },
  interview_alternative_time_invalid: {
    field: "scheduledAt",
    message: "Enter a future alternative interview time.",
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
  offer_alternate_branch_consent_required: {
    field: "alternateBranchAcknowledged",
    message: "Acknowledge the alternate location before accepting this offer.",
  },
  offer_branch_invalid: {
    field: "branchId",
    message: "Choose a workplace from this posting.",
  },
  offer_deadline_future_required: {
    field: "responseDeadline",
    message: "Enter a response deadline in the future.",
  },
  offer_extension_deadline_invalid: {
    field: "requestedUntil",
    message: "Enter an extension deadline later than the current deadline.",
  },
  offer_pdf_invalid: {
    field: "file",
    message: "Attach a clean PDF uploaded for this offer.",
  },
  reason_too_long: {
    field: "reason",
    message: "Keep the reason to 500 characters or fewer.",
  },
  requirement_document_missing: {
    field: "requirementFiles",
    message: "Choose every supporting document required by this posting.",
  },
  reason_too_short: {
    field: "reason",
    message: "Write a reason with 5 characters or more.",
  },
  resume_document_missing: {
    field: "resumeDocumentId",
    message: "Choose a resume from your library.",
  },
  resume_too_large: {
    field: "file",
    message: "The resume is larger than 5 MB.",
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
  interview: "Interview not found.",
  interview_reschedule_request: "Reschedule request not found.",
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
  application_access_revoked:
    "The applicant withdrew or was rejected. Contact details and files are no longer available.",
  student_account_only: "This page belongs to the student account.",
};

const applicationConflictCopy: Record<
  Exclude<ApplicationConflictReason, "posting_year_level_too_low">,
  string
> = {
  application_already_open:
    "You already have an ongoing application for this posting.",
  application_compare_posting_mismatch:
    "Compare candidates only from the same posting.",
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
  company_review_missing:
    "The Company Auditor has not seen the company registration evidence.",
  company_review_open:
    "The Company Auditor is still reviewing the company registration.",
  company_review_rejected:
    "The Company Auditor rejected the company registration. Correct the evidence.",
  company_review_returned:
    "The Company Auditor returned the company registration. Correct the evidence.",
  company_suspended: "The school suspended recruitment for this company.",
  company_unavailable: "The company is no longer available.",
  company_vacant:
    "The company has no active representative. Recruitment is paused until a successor is approved.",
  evidence_restricted:
    "The company needs to renew expired evidence before recruiting.",
  company_unverified: "The company is not verified for recruitment.",
  membership_inactive:
    "An active company membership is needed to act for the company.",
  representative_review_missing:
    "The Company Auditor has not seen this representative's authority.",
  representative_review_open:
    "The Company Auditor is still reviewing this representative's authority.",
  representative_review_rejected:
    "The Company Auditor rejected this representative's authority.",
  representative_review_returned:
    "The Company Auditor returned this representative's authority. Correct the evidence.",
  enrollment_required: "You must be enrolled in the active term.",
  file_not_ready_for_download: "The file is not ready for download.",
  file_not_ready_for_sharing: "The file is not ready for sharing.",
  interview_attendance_already_confirmed:
    "You already confirmed attendance for this interview.",
  interview_cancelled: "The interview was cancelled.",
  interview_not_active: "The interview can no longer be changed.",
  interview_not_scheduled: "No interview is scheduled for this application.",
  interview_reschedule_already_requested:
    "A reschedule request is already waiting for the employer.",
  interview_reschedule_not_pending:
    "This reschedule request was already decided.",
  interview_reschedule_alternative_unavailable:
    "No alternative interview time is waiting for your response.",
  interview_attendance_already_recorded:
    "Attendance was already recorded for this interview.",
  offer_already_answered: "The offer was already answered.",
  offer_already_issued: "The application already holds a pending offer.",
  offer_expired: "The offer expired.",
  offer_extension_already_pending:
    "An extension request is already waiting for the employer.",
  offer_extension_not_pending: "This extension request is no longer open.",
  offer_no_longer_open: "The offer is no longer open.",
  offer_not_open: "The offer is not open.",
  offer_reissue_invalid: "This offer cannot be reissued.",
  ongoing_placement_exists: "You already hold an ongoing placement.",
  posting_archived: "The posting is no longer open.",
  posting_not_open: "The posting is not open.",
  posting_taken_down: "The posting is unavailable.",
  posting_program_mismatch: "This posting is for another program.",
  program_required_hours_missing: "The program has no required hours target.",
  reapply_not_allowed:
    "This posting does not accept new applications after a rejected or withdrawn attempt.",
};

const applicationDatabaseCopy: Record<ApplicationDatabaseReason, string> = {
  answer_offer: "Could not answer the offer.",
  authorize: "Could not check permissions.",
  bulk_review: "Could not save the bulk review.",
  compare_applications: "Could not compare the applications.",
  compare_offers: "Could not compare the offers.",
  change_interview: "Could not change the interview.",
  confirm_interview: "Could not confirm the interview.",
  decide_offer_extension: "Could not decide the extension request.",
  decide_interview_reschedule: "Could not decide the reschedule request.",
  cancel_interview: "Could not cancel the interview.",
  record_interview_attendance: "Could not record interview attendance.",
  discard_application_draft: "Could not discard the application draft.",
  expire_offers: "Could not expire the offers.",
  load_application_form: "Could not load the application form.",
  offer_reminders: "Could not process the offer reminders.",
  posting_takedown: "Could not record the posting takedown.",
  preview_application: "Could not preview the application.",
  read_account_key: "Could not read your account key.",
  read_application: "Could not read the application.",
  read_applications: "Could not read the applications.",
  read_application_drafts: "Could not read your application drafts.",
  read_document: "Could not read the document.",
  read_offer: "Could not read the offer.",
  read_offer_context: "Could not read the offer details.",
  read_offer_document: "Could not read the offer document.",
  read_your_applications: "Could not read your applications.",
  read_your_documents: "Could not read your documents.",
  read_your_offers: "Could not read your offers.",
  record_interview: "Could not record the interview.",
  record_uploaded_file: "Could not record the uploaded file.",
  reissue_offer: "Could not reissue the offer.",
  request_interview_time: "Could not request a new interview time.",
  request_offer_extension: "Could not request the extension.",
  run_offer_deadline_jobs: "Could not run the offer deadline jobs.",
  save_application_draft: "Could not save the application draft.",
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

export const mapApplicationFailure = (error: ApplicationError) => {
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

const notificationUnavailableCopy: Record<
  NotificationUnavailableError["reason"],
  string
> = {
  mail_delivery_failed: "The email was not sent. Try again later.",
  mail_auth_failed:
    "The email service could not sign in. Ask an administrator to check the mail settings.",
  mail_quota_exceeded: "The email sending limit was reached. Try again later.",
  mailer_not_configured:
    "The email service is not configured. Ask an administrator to check the mail settings.",
};

const notificationUnavailableMessage = (error: NotificationUnavailableError) =>
  notificationUnavailableCopy[error.reason];

export const mapNotificationFailure = (error: NotificationError) => {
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
        logCause: error.cause ?? error,
        message: notificationUnavailableMessage(error),
      };

      return failure;
    }

    default: {
      return unreachable(error);
    }
  }
};

const identityValidationCopy: Record<IdentityValidationReason, string> = {
  choose_a_session_to_sign_out: "Choose a session to sign out.",
  choose_an_invitation_role: "Choose an OJT Adviser or Company Auditor.",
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
  an_active_admin_already_exists: "An active Admin already exists.",
  you_cannot_deactivate_the_last_active_admin:
    "You cannot deactivate the last active admin.",
  you_cannot_deactivate_the_last_active_auditor:
    "You cannot deactivate the last active auditor.",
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

export const mapIdentityFailure = (error: IdentityError) => {
  switch (error._tag) {
    case "IdentityValidationError": {
      return moduleFailure("VALIDATION", identityValidationCopy[error.reason]);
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

const auditDatabaseCopy: Record<AuditDatabaseReason, string> = {
  append_audit_row: "Could not record the audit entry.",
  archive_audit_rows: "Could not archive the audit records.",
  authorize: "Could not read the permissions.",
  read_audit_target: "Could not read the audit history.",
  read_audit_trail: "Could not read the audit history.",
};

const auditForbiddenCopy: Record<AuditForbiddenReason, string> = {
  export_reason_required: "Enter an export reason of up to 500 characters.",
  action_not_allowed: "You do not have permission for this action.",
};

export const mapAuditFailure = (error: AuditError) => {
  switch (error._tag) {
    case "AuditDatabaseError": {
      return databaseFailure(
        auditDatabaseCopy[error.reason],
        error.cause ?? error
      );
    }

    case "AuditForbiddenError": {
      return moduleFailure("FORBIDDEN", auditForbiddenCopy[error.reason]);
    }

    default: {
      return unreachable(error);
    }
  }
};
