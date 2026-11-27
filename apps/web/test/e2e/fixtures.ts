/** The rows the seed wrote. The setup file writes this list for the specs. */
import { existsSync, readFileSync } from "node:fs";

import { fixturesPath } from "./env";

export interface E2eFixtures {
  admin: { email: string; password: string };
  clearance: { id: string };
  company: { address: string; id: string; name: string };
  dataRequest: { id: string };
  finishOjt: {
    email: string;
    narrativeSubmissionId: string;
    placementId: string;
  };
  finishOjtSend: { email: string; placementId: string };
  litoPlacement: { id: string };
  narrative: { submissionId: string };
  placement: { id: string; recordedMinutes: number; studentCode: string };
  recovery: {
    placementId: string;
    sectionCode: string;
    sectionCourseId: string;
    staffName: string;
    studentId: string;
    userId: string;
  };
  review: { requestId: string };
  rico: {
    narrativeSubmissionId: string;
    placementId: string;
    warSubmissionId: string;
  };
  section: { code: string; id: string };
  sectionCourse: { id: string };
  student: { name: string; profileId: string; studentId: string };
  students: {
    ana: { email: string; profileId: string };
    jose: { email: string; profileId: string };
    lito: { email: string; profileId: string };
    marco: { applicationId: string; email: string; profileId: string };
    omar: { email: string; profileId: string };
    perla: { email: string; profileId: string };
  };
  studentOffers: {
    nina: {
      applyPostingId: string;
      email: string;
      offerApplicationId: string;
      offerId: string;
      offerPostingId: string;
      profileId: string;
    };
    noa: {
      email: string;
      offerApplicationId: string;
      offerId: string;
      profileId: string;
    };
  };
  term: { code: string; id: string; name: string };
  verificationCase: { id: string };
  war: {
    draftReportId: string;
    signedReportId: string;
    signedSubmissionId: string;
  };
}

let cached: E2eFixtures | null = null;

export const fixtures = (): E2eFixtures => {
  if (cached) {
    return cached;
  }
  if (!existsSync(fixturesPath)) {
    throw new Error(
      `The seed did not write ${fixturesPath}. Run the global setup first.`
    );
  }
  cached = JSON.parse(readFileSync(fixturesPath, "utf-8")) as E2eFixtures;
  return cached;
};
