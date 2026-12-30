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
import {
  minutesLabel,
  recordingBlockedMessage,
} from "@catalyst-v2/core/ojt-records/contract";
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
import { Schema } from "effect";

import { unreachable } from "./shared.server.js";
import type { ModuleFailure } from "./shared.server.js";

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
  external_host_evidence_required: () =>
    "Upload business evidence and correct each returned item before submitting the host.",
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
    "The company verification is no longer valid. Ask your adviser or Company Auditor to review it again.",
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

export const mapPlacementFailure: (error: PlacementError) => ModuleFailure = (
  error
) => {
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
  file_infected_scan: () =>
    "The file failed the safety scan. Upload another file.",
  file_not_owned: () => "Each file must belong to you.",
  hold_dates_invalid: () =>
    "Enter a valid hold start date and an optional end date after it.",
  hold_reason_too_short: () => "Write a hold reason with 5 characters or more.",
  moa_covered_from_required: () => "Enter the date the MOA coverage starts.",
  moa_covered_until_before_from: () =>
    "The MOA coverage end date must fall on or after the start date.",
  export_too_large: () =>
    "This workbook exceeds the 1,000-placement export limit.",
  pef_invalid: () =>
    "Check the evaluation details and refresh the record before trying again.",
  certificate_invalid: () =>
    "Confirm physical delivery and enter the certified hours as a positive whole number.",
  moa_notarized_required: () => "Notarized MOA coverage requires notarization.",
  moa_reference_or_document_required: () =>
    "Link an agreement reference or upload the signed notarized MOA.",
  overtime_dates_invalid: () =>
    "Enter a valid overtime start date and an optional end date after it.",
  overtime_document_required: () => "Upload the signed overtime letter.",
  overtime_limit_invalid: () =>
    "Enter a whole-minute overtime limit greater than zero.",
  overtime_reason_too_short: () =>
    "Write a reason with 5 characters or more when denying overtime.",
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
  war_day_range_overlap: () =>
    "Each time range must not overlap another range.",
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
  recording_blocked: ({ status }) =>
    status === "placement_closed" ||
    status === "placement_paused" ||
    status === "formal_hold" ||
    status === "moa_coverage_missing"
      ? recordingBlockedMessage(status)
      : "You do not have permission for this action.",
  moa_coverage_invalid: () =>
    "The MOA coverage dates do not cover this placement start.",
  hold_not_found: () => "This hold was not found.",
  hold_already_released: () => "This hold was already released.",
  overtime_not_pending: () => "This overtime letter already has a decision.",
  summary_not_allowed: () => "You do not have permission to read this summary.",
  war_printed_total_mismatch: () =>
    "The printed total does not match the recorded structured minutes. Return the report for correction.",
  war_rest_day_required: () =>
    "A full week needs a day off or no-duty day. Add the rest marker or an Adviser resolution.",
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
  release_credit: "Could not release placement credit.",
  review_moa_proposal: "Could not save the MOA proposal decision.",
  save_report_decision: "Could not save the report decision.",
  save_report_draft: "Could not save the report draft.",
  save_time_record: "Could not save the time record.",
  submit_report: "Could not submit the report.",
  submit_signed_report: "Could not submit the signed report.",
  submit_time_record: "Could not submit the time record.",
  confirm_moa_coverage: "Could not save the MOA coverage.",
  create_hold: "Could not record the hold.",
  create_moa_coverage: "Could not save the MOA coverage.",
  create_overtime_authorization: "Could not submit the overtime letter.",
  decide_overtime: "Could not save the overtime decision.",
  decide_overtime_authorization: "Could not save the overtime decision.",
  confirm_completion:
    "Could not save the completion review. Refresh and try again.",
  record_pef: "Could not record this evaluation. Try again.",
  record_certificate: "Could not record the physical certificate. Try again.",
  read_work_records: "Could not read the work records.",
  release_hold: "Could not release the hold.",
  submit_overtime: "Could not submit the overtime letter.",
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

export const mapOjtRecordsFailure: (error: OjtRecordsError) => ModuleFailure = (
  error
) => {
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
