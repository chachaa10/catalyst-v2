import type {
  DocumentConflictReason,
  DocumentDatabaseReason,
  DocumentError,
  DocumentForbiddenReason,
  DocumentNotFoundReason,
  DocumentValidationReason,
  FileStorageFailureReason,
} from "@catalyst-v2/core/documents";
import type {
  InternshipConflictReason,
  InternshipDatabaseReason,
  InternshipError,
  InternshipForbiddenReason,
  InternshipNotFoundReason,
  InternshipValidationReason,
} from "@catalyst-v2/core/internships";
import type {
  ReportingConflictReason,
  ReportingDatabaseReason,
  ReportingError,
  ReportingForbiddenReason,
  ReportingNotFoundReason,
  ReportingValidationReason,
} from "@catalyst-v2/core/reporting";
import type {
  RequestConflictReason,
  RequestDatabaseReason,
  RequestError,
  RequestFieldErrorReason,
  RequestForbiddenReason,
  RequestNotFoundReason,
  RequestValidationError,
  RequestValidationReason,
} from "@catalyst-v2/core/requests";
import type {
  ProfileFieldErrorReason,
  StudentConflictReason,
  StudentDatabaseReason,
  StudentError,
  StudentForbiddenReason,
  StudentNotFoundReason,
  StudentValidationReason,
} from "@catalyst-v2/core/students";
import type {
  VerificationConflictReason,
  VerificationDatabaseReason,
  VerificationError,
  VerificationForbiddenReason,
  VerificationNotFoundReason,
  VerificationValidationReason,
} from "@catalyst-v2/core/verification";

import type { ModuleFailure } from "./shared.server.js";
import {
  databaseFailure,
  moduleFailure,
  unreachable,
  validationFieldsFailure,
} from "./shared.server.js";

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
  enter_gender: "Enter your gender.",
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

export const mapStudentFailure = (error: StudentError) => {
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
  choose_distinct_registered_locations:
    "Choose distinct locations registered to this company and enter a positive target for each.",
  choose_an_allowance_category: "Choose an allowance classification.",
  choose_approved_application_requirements:
    "Choose only approved application requirements.",
  choose_distinct_posting_skills:
    "Choose each active skill once, as required or preferred.",
  choose_company_programs:
    "Choose at least one active school program or allow all programs.",
  enter_a_future_publication_time:
    "Choose a future publication time on or before the application deadline.",
  enter_posting_responsibilities:
    "Describe the responsibilities for this internship.",
  choose_a_review_decision: "Choose a review decision.",
  choose_a_valid_takedown_category: "Choose a valid takedown category.",
  choose_the_company_for_the_posting: "Choose the company for the posting.",
  choose_the_program_for_the_posting: "Choose the program for the posting.",
  enter_500_slots_or_fewer: "Enter 500 slots or fewer.",
  enter_a_search_name_with_100_characters_or_fewer:
    "Enter a search name with 100 characters or fewer.",
  enter_a_valid_date: "Enter a valid date.",
  enter_one_slot_or_more: "Enter one slot or more.",
  enter_the_work_location: "Enter the work location.",
  keep_the_archive_reason_to_500_characters_or_fewer:
    "Keep the archive reason to 500 characters or fewer.",
  keep_the_review_note_to_2000_characters_or_fewer:
    "Keep the review note to 2000 characters or fewer.",
  keep_the_takedown_explanation_to_2000_characters_or_fewer:
    "Keep the takedown explanation to 2000 characters or fewer.",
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
  write_a_takedown_explanation_with_5_characters_or_more:
    "Write a takedown explanation with 5 characters or more.",
};

const internshipNotFoundCopy: Record<InternshipNotFoundReason, string> = {
  company_not_found: "Company not found.",
  posting_not_found: "Posting not found.",
  saved_search_not_found: "Saved search not found.",
};

const internshipForbiddenCopy: Record<InternshipForbiddenReason, string> = {
  action_not_allowed: "You do not have permission for this action.",
  company_review_missing:
    "The Company Auditor has not seen the company registration evidence.",
  company_review_open:
    "The Company Auditor is still reviewing the company registration.",
  company_review_rejected:
    "The Company Auditor rejected the company registration. Correct the evidence.",
  company_review_returned:
    "The Company Auditor returned the company registration. Correct the evidence.",
  company_suspended: "The school suspended recruitment for this company.",
  evidence_restricted:
    "The company needs to renew expired evidence before recruiting.",
  internship_discovery_belongs_to_the_student_account:
    "Internship discovery belongs to the student account.",
  membership_inactive:
    "An active company membership is needed to act for the company.",
  recruitment_not_allowed: "Recruitment is not allowed.",
  representative_review_missing:
    "The Company Auditor has not seen this representative's authority.",
  representative_review_open:
    "The Company Auditor is still reviewing this representative's authority.",
  representative_review_rejected:
    "The Company Auditor rejected this representative's authority.",
  representative_review_returned:
    "The Company Auditor returned this representative's authority. Correct the evidence.",
  representative_vacant:
    "The company has no active representative. Recruitment is paused until a successor is approved.",
  the_posting_belongs_to_another_company:
    "The posting belongs to another company.",
};

const internshipConflictCopy: Record<InternshipConflictReason, string> = {
  published_posting_terms_are_locked:
    "Duplicate this posting to change its published terms. You can correct the description or extend the application deadline here.",
  cancel_scheduled_publication_first:
    "Cancel the scheduled publication before continuing.",
  only_independent_drafts_can_be_deleted:
    "Only drafts without applications, placements or saved references can be deleted.",
  a_closed_posting_does_not_change: "A closed posting does not change.",
  reached_target_requires_override:
    "This location reached its target. Choose Reopen above target to continue accepting applications.",
  a_posting_reopens_before_its_deadline_while_the_term_is_active:
    "A posting reopens before its deadline while the term is active.",
  close_the_posting_and_open_a_new_one_after_the_first_application:
    "Close the posting and open a new one after the first application.",
  deadline_passed: "The deadline has passed.",
  free_slot_missing: "The posting holds no free slot.",
  not_a_draft: "The posting is not a draft.",
  only_a_published_posting_can_be_taken_down:
    "Only a published or closed posting can be taken down.",
  only_a_published_posting_closes: "Only a published posting closes.",
  posting_already_taken_down: "The posting is already taken down.",
  posting_correction_approved:
    "The posting correction is already approved for republication.",
  posting_correction_under_review:
    "The posting correction is under Auditor review.",
  posting_has_unresolved_applications:
    "Resolve every remaining application one at a time before archiving.",
  posting_not_closed: "Only a closed posting can be archived.",
  posting_not_taken_down: "The posting is not under a takedown.",
  posting_takedown_review_not_pending:
    "The posting has no correction waiting for Auditor review.",
  posting_takedown_review_pending:
    "The posting takedown review is already pending.",
  posting_takedown_review_required:
    "The posting needs Auditor review before republication.",
  publish_failed_schedule_manually:
    "Review the draft and publish it manually after a failed schedule.",
  representative_vacant:
    "The company has no active representative. Recruitment is paused until a successor is approved.",
  takedown_review_required:
    "The posting needs Auditor review before republication.",
  term_not_active: "The term takes no new posting.",
  the_posting_is_not_a_draft_with_a_free_slot_and_a_future_deadline:
    "The posting is not a draft with a free slot and a future deadline.",
  the_slots_cannot_fall_below_the_filled_slots:
    "The slots cannot fall below the filled slots.",
};

const internshipDatabaseCopy: Record<InternshipDatabaseReason, string> = {
  authorize: "Could not read the permissions.",
  could_not_archive_the_posting: "Could not archive the posting.",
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
  could_not_request_posting_republish: "Could not request posting review.",
  could_not_review_posting_republish: "Could not review the corrected posting.",
  could_not_save_the_bookmark: "Could not save the bookmark.",
  could_not_save_the_posting: "Could not save the posting.",
  could_not_save_the_search: "Could not save the search.",
  could_not_take_down_the_posting: "Could not take down the posting.",
  could_not_update_the_search: "Could not update the search.",
  read_clearance: "Could not read the clearance.",
};

export const mapInternshipFailure = (error: InternshipError) => {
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
  upload_quota:
    "You have reached your upload allowance. Contact your administrator.",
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

const fileStorageCopy: Record<FileStorageFailureReason, string> = {
  storage_failed: "Could not save or retrieve the file. Try again later.",
  storage_not_configured:
    "File storage is not configured. Ask an administrator to check the file settings.",
  storage_quota_exceeded:
    "File storage is full. Ask an administrator to free space.",
  storage_timeout: "The file service took too long. Try again later.",
};

export const mapDocumentFailure = (error: DocumentError) => {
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

    case "FileStorageError": {
      const failure: ModuleFailure = {
        code: "UNAVAILABLE",
        logCause: error.cause ?? error,
        message: fileStorageCopy[error.reason],
      };

      return failure;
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

export const mapReportingFailure = (error: ReportingError) => {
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
  could_not_verify_the_email_address:
    "Could not verify your new email address.",
  could_not_withdraw_the_request: "Could not withdraw the request.",
};

export const mapRequestFailure = (error: RequestError) => {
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
    choose_an_company_manager: "Choose an auditor.",
    choose_an_company_manager_account: "Choose an auditor account.",
    choose_the_evidence_files_again: "Choose the evidence files again.",
    missing_revision:
      "Reload the request. The decision needs the copy that waits for a check.",
    the_account_holds_no_company_scope: "The account holds no company scope.",
    the_case_already_holds_this_company_manager:
      "The case already holds this auditor.",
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
    "The Company Auditor has not seen the company registration evidence.",
  company_review_open:
    "The Company Auditor is still reviewing the company registration.",
  company_review_rejected:
    "The Company Auditor rejected the company registration. Correct the evidence.",
  company_review_returned:
    "The Company Auditor returned the company registration. Correct the evidence.",
  company_suspended: "The school suspended recruitment for this company.",
  evidence_restricted:
    "The company needs to renew expired evidence before recruiting.",
  membership_inactive:
    "An active company membership is needed to act for the company.",
  only_a_company_manager_can_claim_a_request:
    "Only a Company Auditor can claim a request.",
  only_a_company_manager_can_decide_a_request:
    "Only a Company Auditor can decide a request.",
  only_a_company_manager_can_declare_a_conflict:
    "Only a Company Auditor can declare a conflict.",
  only_an_admin_can_assign_a_request: "Only an Admin can assign a request.",
  only_the_company_manager_can_read_the_review_evidence:
    "Only the Company Auditor can read the review evidence.",
  recruitment_is_not_allowed: "Recruitment is not allowed.",
  recruitment_not_allowed: "Recruitment is not allowed.",
  representative_review_missing:
    "The Company Auditor has not seen this representative's authority.",
  representative_review_open:
    "The Company Auditor is still reviewing this representative's authority.",
  representative_review_rejected:
    "The Company Auditor rejected this representative's authority.",
  representative_review_returned:
    "The Company Auditor returned this representative's authority. Correct the evidence.",
  representative_vacant:
    "The company has no active representative. Recruitment is paused until a successor is approved.",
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
  could_not_complete_the_action: "Could not complete the request.",
  could_not_decide_the_request: "Could not decide the request.",
  could_not_declare_the_conflict: "Could not declare the conflict.",
  could_not_read_cases: "Could not read cases.",
  could_not_read_the_case: "Could not read the case.",
  could_not_read_the_clearance: "Could not read the clearance.",
  could_not_read_the_company_manager_accounts:
    "Could not read the auditor accounts.",
  could_not_read_the_evidence_file: "Could not read the evidence file.",
  could_not_read_the_request: "Could not read the request.",
  could_not_read_the_requests: "Could not read the requests.",
  could_not_read_the_review_request: "Could not read the review request.",
  could_not_reassign_the_case: "Could not reassign the case.",
  could_not_reopen_the_case: "Could not reopen the case.",
  could_not_submit_the_evidence: "Could not submit the evidence.",
};

export const mapVerificationFailure = (error: VerificationError) => {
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
