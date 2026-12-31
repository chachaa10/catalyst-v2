import type {
  StudentApplyBlockerCode,
  StudentApplyContext,
  StudentDocumentBlocker,
} from "@catalyst-v2/core/applications";
import type {
  DiscoveredPosting,
  EligibilityProblem,
  EligibilityProblemCode,
  EligibilityProblemFacts,
  MatchReason,
  MatchReasonCode,
  PostingEligibility,
  PostingMatching,
} from "@catalyst-v2/core/internships";

export const consentText =
  "I agree that the company may read my resume and endorsement letter.";

export const sharingAcknowledgmentText =
  "I agree to share my resume, endorsement letter and application details with this employer for this application.";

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
  ["company_vacant", "The company is not recruiting right now."],
  ["deadline_passed", "The application deadline passed."],
  [
    "evidence_restricted",
    "The company needs to renew expired evidence before accepting applications.",
  ],
  ["enrollment_required", "You must be enrolled in the active term."],
  ["ongoing_placement_exists", "You already hold an ongoing placement."],
  ["posting_closed", "The posting is closed."],
  ["posting_program_mismatch", "This posting is for another program."],
  ["posting_taken_down", "The posting is unavailable."],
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
  [
    "company_review_missing",
    "The company registration evidence is not yet reviewed.",
  ],
  ["company_review_open", "The company registration is still under review."],
  [
    "company_review_rejected",
    "The company registration was rejected. Evidence must be corrected.",
  ],
  [
    "company_review_returned",
    "The company registration was returned for correction.",
  ],
  ["company_suspended", "The school suspended recruitment for this company."],
  ["company_unavailable", "The company is no longer available."],
  ["company_vacant", "The company is not recruiting right now."],
  ["company_unverified", "The company is not verified for recruitment."],
  [
    "evidence_restricted",
    "The company needs to renew expired evidence before recruiting.",
  ],
  [
    "membership_inactive",
    "An active company membership is needed to act for the company.",
  ],
  [
    "representative_review_missing",
    "The representative authority is not yet reviewed.",
  ],
  [
    "representative_review_open",
    "The representative authority is still under review.",
  ],
  [
    "representative_review_rejected",
    "The representative authority was rejected.",
  ],
  [
    "representative_review_returned",
    "The representative authority was returned for correction.",
  ],
  ["enrollment_required", "You must be enrolled in the active term."],
  ["offer_expired", "The offer expired."],
  ["offer_no_longer_open", "The offer is not open."],
  ["ongoing_placement_exists", "You already hold an ongoing placement."],
  ["posting_archived", "The posting is no longer open."],
  ["posting_not_open", "The posting is not open."],
  ["posting_program_mismatch", "This posting is for another program."],
  ["posting_taken_down", "The posting is unavailable."],
  ["posting_year_level_too_low", "This posting needs a higher year level."],
  [
    "program_required_hours_missing",
    "The program has no required hours target.",
  ],
]);

export const offerBlockedReasonLabelFor = (code: string) =>
  offerBlockedCopy.get(code) ?? code;

export interface ApplyBlockerCopy {
  readonly actionLabel: string;
  readonly message: string;
  readonly nextStep: string;
}

const applyBlockerCopy: Record<StudentApplyBlockerCode, ApplyBlockerCopy> = {
  already_applied: {
    actionLabel: "View application",
    message: "You already have an ongoing application for this posting.",
    nextStep: "Track the existing application instead of submitting another.",
  },
  company_suspended: {
    actionLabel: "Explore internships",
    message: "The school suspended recruitment for this company.",
    nextStep: "Look for another verified company or check back later.",
  },
  company_unverified: {
    actionLabel: "Explore internships",
    message: "The company is not verified for recruitment.",
    nextStep: "Look for another verified company or check back later.",
  },
  company_vacant: {
    actionLabel: "Explore internships",
    message: "The company is not recruiting right now.",
    nextStep: "Look for another verified company or check back later.",
  },
  evidence_restricted: {
    actionLabel: "Explore internships",
    message:
      "The company needs to renew expired evidence before accepting applications.",
    nextStep: "Look for another verified company or check back later.",
  },
  deadline_passed: {
    actionLabel: "View internship",
    message: "The application deadline passed.",
    nextStep: "The posting no longer accepts applications.",
  },
  enrollment_required: {
    actionLabel: "Open profile",
    message: "You must be enrolled in the active term.",
    nextStep: "Check your enrollment details or look for another posting.",
  },
  missing_endorsement: {
    actionLabel: "Open documents",
    message: "You have no adviser-signed endorsement letter on file yet.",
    nextStep:
      "Upload a PDF, JPG or PNG endorsement letter in step 2 or from your documents.",
  },
  missing_requirement: {
    actionLabel: "Open documents",
    message: "You have no supporting document on file for this posting yet.",
    nextStep:
      "Upload a PDF, JPG or PNG supporting document in step 2 or from your documents.",
  },
  missing_resume: {
    actionLabel: "Open documents",
    message: "You have no resume on file yet.",
    nextStep: "Upload a PDF resume in step 2 or from your documents.",
  },
  no_slots: {
    actionLabel: "Explore internships",
    message: "The posting holds no free slot.",
    nextStep: "Look for another open posting.",
  },
  ongoing_placement: {
    actionLabel: "View placement",
    message: "You already hold an ongoing placement.",
    nextStep: "Review your current placement before applying again.",
  },
  ongoing_placement_exists: {
    actionLabel: "Open profile",
    message: "You already hold an ongoing placement.",
    nextStep: "Check your enrollment details or look for another posting.",
  },
  posting_program_mismatch: {
    actionLabel: "Open profile",
    message: "This posting is for another program.",
    nextStep: "Check your enrollment details or look for another posting.",
  },
  posting_taken_down: {
    actionLabel: "Explore internships",
    message: "The posting is unavailable.",
    nextStep: "Look for another open posting.",
  },
  posting_year_level_too_low: {
    actionLabel: "Open profile",
    message: "This posting needs a higher year level.",
    nextStep: "Check your enrollment details or look for another posting.",
  },
  reapply_blocked: {
    actionLabel: "Explore internships",
    message:
      "This employer does not accept a new application after a rejected or withdrawn attempt.",
    nextStep: "Look for another open posting.",
  },
};

export interface ApplyBlockerView extends ApplyBlockerCopy {
  readonly code: StudentApplyBlockerCode;
  readonly href: string | null;
}

export const applyBlockerCopyFor = (code: StudentApplyBlockerCode) =>
  applyBlockerCopy[code];

export type ApplyContextView = Omit<
  StudentApplyContext,
  "blocked" | "warnings"
> & {
  readonly blocked: readonly ApplyBlockerView[];
  readonly warnings: readonly ApplyBlockerView[];
};

const applyBlockerViewFor = (blocker: StudentDocumentBlocker) => {
  const copy = applyBlockerCopy[blocker.code];

  return {
    actionLabel: copy.actionLabel,
    code: blocker.code,
    href: blocker.href,
    message: copy.message,
    nextStep: copy.nextStep,
  } satisfies ApplyBlockerView;
};

export const applyContextWithCopy = (context: StudentApplyContext) =>
  ({
    ...context,
    blocked: context.blocked.map(applyBlockerViewFor),
    warnings: context.warnings.map(applyBlockerViewFor),
  }) satisfies ApplyContextView;

export interface EligibilityProblemView {
  readonly actionHref: string | null;
  readonly actionLabel: string | null;
  readonly code: EligibilityProblemCode;
  readonly message: string;
  readonly nextStep: string;
}

interface EligibilityCopy {
  readonly actionLabel: string;
  readonly message: (facts: EligibilityProblemFacts) => string;
  readonly nextStep: string;
}

const eligibilityCopy: Record<EligibilityProblemCode, EligibilityCopy> = {
  below_start_year: {
    actionLabel: "Talk to your adviser",
    message: (facts) =>
      `This posting needs year ${facts.startYear ?? 0} or higher. You are in year ${facts.yearLevel ?? 0}.`,
    nextStep: "Ask your adviser when your OJT placement can start.",
  },
  missing_resume: {
    actionLabel: "Upload resume",
    message: () => "You have no resume on file yet.",
    nextStep: "Upload your resume in your documents before you apply.",
  },
  not_enrolled: {
    actionLabel: "Get help",
    message: () => "You are not enrolled in the active academic term.",
    nextStep:
      "Contact your registrar or adviser so your enrollment is updated before you apply.",
  },
  ongoing_application: {
    actionLabel: "Open application",
    message: () => "You already have an ongoing application for this posting.",
    nextStep: "Track the next step in My applications.",
  },
  ongoing_placement: {
    actionLabel: "View my placement",
    message: () => "You already have an ongoing placement.",
    nextStep:
      "New applications are blocked while a placement is ongoing. Contact your adviser if it needs to change.",
  },
  program_mismatch: {
    actionLabel: "Browse all internships",
    message: (facts) => {
      const programs =
        facts.postingPrograms !== null && facts.postingPrograms.length > 0
          ? facts.postingPrograms
          : "another program";

      return `This posting is for ${programs}. Your program is ${facts.ownProgram ?? "not set"}.`;
    },
    nextStep: "Look for openings that accept your program.",
  },
  reapply_blocked: {
    actionLabel: "View application history",
    message: () =>
      "This employer does not accept new applications after a rejected or withdrawn attempt.",
    nextStep: "Check your application history or look for another internship.",
  },
};

export const eligibilityProblemViewFor = (problem: EligibilityProblem) => {
  const copy = eligibilityCopy[problem.code];

  return {
    actionHref: problem.actionHref,
    actionLabel: copy.actionLabel,
    code: problem.code,
    message: copy.message(problem.facts),
    nextStep: copy.nextStep,
  } satisfies EligibilityProblemView;
};

export type PostingEligibilityView = Omit<PostingEligibility, "problems"> & {
  readonly problems: readonly EligibilityProblemView[];
};

export interface MatchReasonView {
  readonly code: MatchReasonCode;
  readonly text: string;
}

export const matchReasonTextFor = (reason: MatchReason) => {
  switch (reason.code) {
    case "all_programs": {
      return "Open to all programs";
    }

    case "program_match": {
      return `For your ${reason.program} program`;
    }

    case "matched_skills": {
      return `Matches your skills: ${reason.skills.join(", ")}`;
    }

    case "program_job_skills": {
      return `Program job skills for ${reason.program}: ${reason.skills.join(", ")}`;
    }

    case "other_skills": {
      return `Other skills mentioned: ${reason.skills.join(", ")}`;
    }

    case "preferred_location": {
      return `In your preferred location: ${reason.location}`;
    }

    default: {
      return "Match reason unavailable";
    }
  }
};

export const matchReasonViewFor = (reason: MatchReason) =>
  ({
    code: reason.code,
    text: matchReasonTextFor(reason),
  }) satisfies MatchReasonView;

export type PostingMatchingView = Omit<PostingMatching, "reasons"> & {
  readonly reasons: readonly MatchReasonView[];
};

export type DiscoveredPostingView = Omit<
  DiscoveredPosting,
  "eligibility" | "matching"
> & {
  readonly eligibility: PostingEligibilityView;
  readonly matching: PostingMatchingView;
};

export const discoveredPostingWithCopy = (posting: DiscoveredPosting) =>
  ({
    ...posting,
    eligibility: {
      ...posting.eligibility,
      problems: posting.eligibility.problems.map(eligibilityProblemViewFor),
    },
    matching: {
      ...posting.matching,
      reasons: posting.matching.reasons.map(matchReasonViewFor),
    },
  }) satisfies DiscoveredPostingView;
