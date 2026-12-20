const nextActorCopy = new Map<string, string>([
  ["employer_another_offer", "Employer — another offer may follow"],
  ["employer_interview", "Employer — interview"],
  ["employer_next_step", "Employer — next step"],
  ["employer_review", "Employer — review"],
  ["employer_review_reschedule", "Employer — review the reschedule request"],
  ["no_further_action", "No further action"],
  ["school_prepare_clearance", "School — prepare clearance"],
  ["student_confirm_interview", "You — confirm interview attendance"],
  ["student_respond_offer", "You — respond to the offer"],
]);

export const nextActorLabelFor = (code: string) =>
  nextActorCopy.get(code) ?? code;

const reapplyLabelCopy = new Map<string, string>([
  ["apply_again", "Apply again"],
  ["reapply", "Reapply"],
]);

export const reapplyLabelFor = (code: string) =>
  reapplyLabelCopy.get(code) ?? code;

const reapplyReasonCopy = new Map<string, string>([
  [
    "application_already_open",
    "You already have an ongoing application for this posting.",
  ],
  ["company_unavailable", "The company cannot accept applications right now."],
  ["deadline_passed", "The application deadline passed."],
  ["enrollment_required", "You must be enrolled in the active term."],
  ["ongoing_placement_exists", "You already hold an ongoing placement."],
  ["posting_closed", "The posting is closed."],
  ["posting_no_free_slot", "The posting holds no free slot."],
  ["posting_program_mismatch", "This posting is for another program."],
  ["posting_year_level_too_low", "This posting needs a higher year level."],
  ["reapply_allowed", "You may submit a new application for this posting."],
  [
    "reapply_not_allowed",
    "This employer does not accept reapplication after a rejected or withdrawn attempt.",
  ],
]);

export const reapplyReasonLabelFor = (code: string) =>
  reapplyReasonCopy.get(code) ?? code;

const offerBlockedCopy = new Map<string, string>([
  ["application_no_longer_open", "The application is no longer open."],
  ["company_suspended", "The school suspended recruitment for this company."],
  ["company_unavailable", "The company is no longer available."],
  ["company_unverified", "The company is not verified for recruitment."],
  ["enrollment_required", "You must be enrolled in the active term."],
  ["offer_expired", "The offer expired."],
  ["offer_no_longer_open", "The offer is not open."],
  ["ongoing_placement_exists", "You already hold an ongoing placement."],
  ["posting_archived", "The posting is no longer open."],
  ["posting_no_free_slot", "The posting holds no free slot."],
  ["posting_not_open", "The posting is not open."],
  ["posting_program_mismatch", "This posting is for another program."],
  ["posting_year_level_too_low", "This posting needs a higher year level."],
  [
    "program_required_hours_missing",
    "The program has no required hours target.",
  ],
]);

export const offerBlockedReasonLabelFor = (code: string) =>
  offerBlockedCopy.get(code) ?? code;
