import { existsSync, readFileSync } from "node:fs";

import { z } from "zod";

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

const e2eFixturesSchema = z.object({
  admin: z.object({ email: z.string(), password: z.string() }),
  clearance: z.object({ id: z.string() }),
  company: z.object({ address: z.string(), id: z.string(), name: z.string() }),
  dataRequest: z.object({ id: z.string() }),
  finishOjt: z.object({
    email: z.string(),
    narrativeSubmissionId: z.string(),
    placementId: z.string(),
  }),
  finishOjtSend: z.object({ email: z.string(), placementId: z.string() }),
  litoPlacement: z.object({ id: z.string() }),
  narrative: z.object({ submissionId: z.string() }),
  placement: z.object({
    id: z.string(),
    recordedMinutes: z.number(),
    studentCode: z.string(),
  }),
  recovery: z.object({
    placementId: z.string(),
    sectionCode: z.string(),
    sectionCourseId: z.string(),
    staffName: z.string(),
    studentId: z.string(),
    userId: z.string(),
  }),
  review: z.object({ requestId: z.string() }),
  rico: z.object({
    narrativeSubmissionId: z.string(),
    placementId: z.string(),
    warSubmissionId: z.string(),
  }),
  section: z.object({ code: z.string(), id: z.string() }),
  sectionCourse: z.object({ id: z.string() }),
  student: z.object({
    name: z.string(),
    profileId: z.string(),
    studentId: z.string(),
  }),
  students: z.object({
    ana: z.object({ email: z.string(), profileId: z.string() }),
    jose: z.object({ email: z.string(), profileId: z.string() }),
    lito: z.object({ email: z.string(), profileId: z.string() }),
    marco: z.object({
      applicationId: z.string(),
      email: z.string(),
      profileId: z.string(),
    }),
    omar: z.object({ email: z.string(), profileId: z.string() }),
    perla: z.object({ email: z.string(), profileId: z.string() }),
  }),
  studentOffers: z.object({
    nina: z.object({
      applyPostingId: z.string(),
      email: z.string(),
      offerApplicationId: z.string(),
      offerId: z.string(),
      offerPostingId: z.string(),
      profileId: z.string(),
    }),
    noa: z.object({
      email: z.string(),
      offerApplicationId: z.string(),
      offerId: z.string(),
      profileId: z.string(),
    }),
  }),
  term: z.object({ code: z.string(), id: z.string(), name: z.string() }),
  verificationCase: z.object({ id: z.string() }),
  war: z.object({
    draftReportId: z.string(),
    signedReportId: z.string(),
    signedSubmissionId: z.string(),
  }),
});

let cached: E2eFixtures | null = null;

export const fixtures = () => {
  if (cached) {
    return cached;
  }

  if (!existsSync(fixturesPath)) {
    throw new Error(
      `The seed did not write ${fixturesPath}. Run the global setup first.`
    );
  }

  const raw: unknown = JSON.parse(readFileSync(fixturesPath, "utf-8"));
  const parsed = e2eFixturesSchema.safeParse(raw);

  if (!parsed.success) {
    throw new Error(`The seed wrote invalid fixtures in ${fixturesPath}.`);
  }

  cached = parsed.data satisfies E2eFixtures;

  return cached;
};
