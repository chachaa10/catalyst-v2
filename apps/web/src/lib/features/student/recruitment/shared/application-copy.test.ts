import type { EligibilityProblemCode } from "@catalyst-v2/core/internships";
import { describe, expect, it } from "vite-plus/test";

import {
  applyBlockerCopyFor,
  consentText,
  eligibilityProblemViewFor,
  sharingAcknowledgmentText,
} from "./application-copy.js";

const blockerCodes = [
  "already_applied",
  "company_suspended",
  "company_unverified",
  "deadline_passed",
  "enrollment_required",
  "missing_endorsement",
  "missing_requirement",
  "missing_resume",
  "no_slots",
  "ongoing_placement",
  "ongoing_placement_exists",
  "posting_program_mismatch",
  "posting_year_level_too_low",
  "reapply_blocked",
] as const;

const eligibilityFacts = {
  ownProgram: null,
  postingPrograms: null,
  startYear: null,
  yearLevel: null,
};

const programFacts = {
  ownProgram: "BSIT",
  postingPrograms: "BSCS, BSIS",
  startYear: null,
  yearLevel: null,
};

const yearFacts = {
  ownProgram: null,
  postingPrograms: null,
  startYear: 3,
  yearLevel: 2,
};

describe("application copy", () => {
  it("keeps the consent and sharing sentences", () => {
    expect([consentText, sharingAcknowledgmentText]).toStrictEqual([
      "I agree that the company may read my resume and endorsement letter.",
      "I agree to share my resume, endorsement letter and application details with this employer for this application.",
    ]);
  });

  it("maps every apply blocker code to its sentence", () => {
    expect(blockerCodes.map(applyBlockerCopyFor)).toStrictEqual([
      {
        actionLabel: "View application",
        message: "You already have an ongoing application for this posting.",
        nextStep:
          "Track the existing application instead of submitting another.",
      },
      {
        actionLabel: "Explore internships",
        message: "The school suspended recruitment for this company.",
        nextStep: "Look for another verified company or check back later.",
      },
      {
        actionLabel: "Explore internships",
        message: "The company is not verified for recruitment.",
        nextStep: "Look for another verified company or check back later.",
      },
      {
        actionLabel: "View internship",
        message: "The application deadline passed.",
        nextStep: "The posting no longer accepts applications.",
      },
      {
        actionLabel: "Open profile",
        message: "You must be enrolled in the active term.",
        nextStep: "Check your enrollment details or look for another posting.",
      },
      {
        actionLabel: "Open documents",
        message: "You have no adviser-signed endorsement letter on file yet.",
        nextStep:
          "Upload a PDF, JPG or PNG endorsement letter in step 2 or from your documents.",
      },
      {
        actionLabel: "Open documents",
        message:
          "You have no supporting document on file for this posting yet.",
        nextStep:
          "Upload a PDF, JPG or PNG supporting document in step 2 or from your documents.",
      },
      {
        actionLabel: "Open documents",
        message: "You have no resume on file yet.",
        nextStep: "Upload a PDF resume in step 2 or from your documents.",
      },
      {
        actionLabel: "Explore internships",
        message: "The posting holds no free slot.",
        nextStep: "Look for another open posting.",
      },
      {
        actionLabel: "View placement",
        message: "You already hold an ongoing placement.",
        nextStep: "Review your current placement before applying again.",
      },
      {
        actionLabel: "Open profile",
        message: "You already hold an ongoing placement.",
        nextStep: "Check your enrollment details or look for another posting.",
      },
      {
        actionLabel: "Open profile",
        message: "This posting is for another program.",
        nextStep: "Check your enrollment details or look for another posting.",
      },
      {
        actionLabel: "Open profile",
        message: "This posting needs a higher year level.",
        nextStep: "Check your enrollment details or look for another posting.",
      },
      {
        actionLabel: "Explore internships",
        message:
          "This employer does not accept a new application after a rejected or withdrawn attempt.",
        nextStep: "Look for another open posting.",
      },
    ]);
  });

  it("builds static eligibility sentences from codes", () => {
    const staticProblems: readonly (readonly [
      EligibilityProblemCode,
      string,
    ])[] = [
      ["not_enrolled", "/student/requests"],
      ["ongoing_placement", "/student/placement"],
      ["ongoing_application", "/student/applications/application-1"],
      ["reapply_blocked", "/student/applications"],
      ["missing_resume", "/student/documents"],
    ];

    expect(
      staticProblems.map(([code, actionHref]) =>
        eligibilityProblemViewFor({
          actionHref,
          code,
          facts: eligibilityFacts,
        })
      )
    ).toStrictEqual([
      {
        actionHref: "/student/requests",
        actionLabel: "Get help",
        code: "not_enrolled",
        message: "You are not enrolled in the active academic term.",
        nextStep:
          "Contact your registrar or adviser so your enrollment is updated before you apply.",
      },
      {
        actionHref: "/student/placement",
        actionLabel: "View my placement",
        code: "ongoing_placement",
        message: "You already have an ongoing placement.",
        nextStep:
          "New applications are blocked while a placement is ongoing. Contact your adviser if it needs to change.",
      },
      {
        actionHref: "/student/applications/application-1",
        actionLabel: "Open application",
        code: "ongoing_application",
        message: "You already have an ongoing application for this posting.",
        nextStep: "Track the next step in My applications.",
      },
      {
        actionHref: "/student/applications",
        actionLabel: "View application history",
        code: "reapply_blocked",
        message:
          "This employer does not accept new applications after a rejected or withdrawn attempt.",
        nextStep:
          "Check your application history or look for another internship.",
      },
      {
        actionHref: "/student/documents",
        actionLabel: "Upload resume",
        code: "missing_resume",
        message: "You have no resume on file yet.",
        nextStep: "Upload your resume in your documents before you apply.",
      },
    ]);
  });

  it("builds dynamic eligibility sentences from facts", () => {
    expect(
      [
        eligibilityProblemViewFor({
          actionHref: "/student/postings?tab=all",
          code: "program_mismatch",
          facts: programFacts,
        }).message,
        eligibilityProblemViewFor({
          actionHref: "/student/postings?tab=all",
          code: "program_mismatch",
          facts: eligibilityFacts,
        }).message,
        eligibilityProblemViewFor({
          actionHref: "/student/requests",
          code: "below_start_year",
          facts: yearFacts,
        }).message,
      ].join("\n")
    ).toBe(
      [
        "This posting is for BSCS, BSIS. Your program is BSIT.",
        "This posting is for another program. Your program is not set.",
        "This posting needs year 3 or higher. You are in year 2.",
      ].join("\n")
    );
  });
});
