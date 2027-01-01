import type {
  AcademicsConflictError,
  CohortError,
  AcademicsConflictReason,
  AcademicsDatabaseReason,
  AcademicsError,
  AcademicsForbiddenReason,
  AcademicsNotFoundReason,
  AcademicsValidationError,
  AcademicsValidationReason,
} from "@catalyst-v2/core/academics";
import type {
  OrganizationsConflictReason,
  OrganizationsDatabaseReason,
  OrganizationsError,
  OrganizationsForbiddenReason,
  OrganizationsNotFoundReason,
  OrganizationsValidationReason,
} from "@catalyst-v2/core/organizations";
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

import { requirementReasonCopyFor } from "#lib/features/student/requirements/copy.ts";

import { unreachable } from "./shared.server.js";
import type { ModuleFailure } from "./shared.server.js";

export const mapCohortFailure = (cause: CohortError) =>
  ({
    code: cause.code,
    fieldErrors:
      cause.fields === undefined
        ? {}
        : Object.fromEntries(
            cause.fields.map((issue) => [issue.field, issue.message])
          ),
    logCause: cause.code === "DATABASE" ? cause : undefined,
    message: cause.message,
  }) satisfies ModuleFailure;

const academicsValidationCopy: Record<AcademicsValidationReason, string> = {
  actor_invalid: "The actor account is invalid.",
  course_hours_invalid: "Enter 1 to 1000 whole hours.",
  handoff_reason_required: "Enter a reason for the adviser handoff.",
  hours_out_of_range: "The hours must be a whole number from 1 to 1000.",
  minutes_invalid: "Enter the target in whole minutes.",
  ojt_start_year_invalid: "Select 3rd year or 4th year.",
  section_code_no_year: "The section code holds no year level.",
  section_duplicate: "A section with this code already exists.",
  section_letter_invalid: "Choose a section letter from A to Z.",
  section_year_mismatch: "The section year must match the program OJT year.",
  term_date_order: "The end date must be after the start date.",
  term_create_planned:
    "Create the term as planned, then configure its cohorts before activation.",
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
  adviser_scope_denied:
    "Your adviser access covers only your assigned program and term.",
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
  adviser_scope_mismatch:
    "The adviser assignment does not match the selected program and term.",
  duplicate_record: "A record with this code already exists.",
  enrollment_program_mismatch:
    "Choose a section course in the student program.",
  enrollment_year_mismatch:
    "Choose a section course for the student year level.",
  program_adviser_exists:
    "This program and term already has an active adviser. Use handoff to replace the owner.",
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
  term_code_exists:
    "A term for this academic year and semester already exists.",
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
  assign_program_adviser: "Could not assign the program adviser.",
  assign_section_course: "Could not assign the section course.",
  authorize: "Could not check permissions.",
  create_section: "Could not create the section.",
  create_section_course: "Could not add the section course.",
  create_term: "Could not create the term.",
  get_active_term: "Could not read the active term.",
  list_advisers: "Could not read advisers.",
  list_program_advisers: "Could not read program advisers.",
  list_courses: "Could not list the courses.",
  list_programs: "Could not list the programs.",
  list_section_courses: "Could not list the section courses.",
  list_sections: "Could not list the sections.",
  list_term_ranges: "Could not list term dates.",
  list_enrollments: "Could not list enrollments.",
  list_terms: "Could not list the terms.",
  read_adviser_scope: "Could not read adviser scope.",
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

export const mapAcademicsFailure: (error: AcademicsError) => ModuleFailure = (
  error
) => {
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
    "All required initial documents are already submitted or approved.",
  notes_too_long: "Keep the submission notes to 1000 characters or fewer.",
  review_reason_too_short: "Write a review reason with 5 characters or more.",
  revision_file_required:
    "Upload the corrected file before you submit the revision.",
  student_record_missing: "The student record is missing.",
  student_record_not_found: "The student record was not found.",
  submission_mode_invalid: "Choose a valid requirement submission mode.",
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
    if (error.reasons === undefined) {
      return "The initial folder is not ready to submit.";
    }

    return error.reasons
      .map((reason) => requirementReasonCopyFor(reason) ?? "")
      .join(" ");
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
  review_requirement: "Could not save the requirement review.",
  save_draft: "Could not save the draft.",
  submit_folder: "Could not submit the folder.",
  submit_requirement: "Could not submit the requirement.",
};

export const mapRequirementsFailure: (
  error: RequirementsError
) => ModuleFailure = (error) => {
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
  profile_invalid: "Check the public company profile fields.",
  proof_file_missing: "Attach proof of authority for this company.",
  proof_required: "Attach proof of authority for this company.",
  reason_required: "The reason is needed.",
  reason_too_long: "Keep the reason to 2000 characters or fewer.",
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
    active_representative_required:
      "Only the active company representative can change the public company profile.",
    company_account_only: "The company placements belong to a company account.",
    company_deletion_not_allowed:
      "Companies are archived instead of permanently deleted.",
    employer_account_only: "The membership belongs to the employer account.",
  };

const organizationsConflictCopy: Record<
  Exclude<OrganizationsConflictReason, "company_already_held">,
  string
> = {
  company_already_archived: "This company is already archived.",
  company_archival_blocked:
    "Resolve active recruitment commitments before archiving this company.",
  company_decision_invalid: "This company cannot take that decision.",
  company_not_archived: "Only an archived company can be restored.",
  company_not_rejected: "Only a rejected company can be resubmitted.",
  employer_holds_another_company:
    "This employer already belongs to another company in this institution.",
  membership_claim_pending: "A claim for this company is already pending.",
  membership_decision_invalid: "This membership cannot take that decision.",
};

const organizationsDatabaseCopy: Record<OrganizationsDatabaseReason, string> = {
  archive_company: "Could not archive the company.",
  authorize: "Could not check permissions.",
  complete_evidence_restoration: "Could not complete company restoration.",
  create_company: "Could not create the company.",
  decide_company: "Could not decide the company.",
  decide_membership: "Could not decide the membership.",
  institution_missing: "No institution is available for the company.",
  read_account: "Could not read the account.",
  read_companies: "Could not read the companies.",
  read_company: "Could not read the company.",
  read_company_lifecycle: "Could not read the company directory.",
  read_memberships: "Could not read the memberships.",
  read_membership: "Could not read the membership.",
  read_placements: "Could not read the placements.",
  request_membership: "Could not request the membership.",
  resubmit_company: "Could not resubmit the company.",
  restore_company: "Could not restore the company.",
  update_company_profile: "Could not update the public company profile.",
};

export const mapOrganizationsFailure: (
  error: OrganizationsError
) => ModuleFailure = (error) => {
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
