import { describe, expect, it } from "vite-plus/test";

import {
  discoveryMatchWeights,
  eligibilityFor,
  matchPosting,
  scheduleCategoryOf,
  toDiscoveredPosting,
} from "./discovery";
import type {
  ApplicationAttempt,
  DiscoveryPostingRecord,
  DiscoveryProfile,
  ProgramRef,
  SkillRef,
} from "./discovery";

const skill = (slug: string, name: string, archived = false) =>
  ({
    archived,
    name,
    slug,
  }) satisfies SkillRef;

const programRef = (slug: string, abbreviation: string, ojtStartYear = 4) =>
  ({
    abbreviation,
    name: `${abbreviation} Program`,
    ojtStartYear,
    slug,
  }) satisfies ProgramRef;

const baseProfile = (overrides: Partial<DiscoveryProfile> = {}) =>
  ({
    activeEnrolled: true,
    applications: [],
    bookmarkedPostingSlugs: [],
    hasResume: true,
    ongoingPlacement: false,
    preferredLocations: ["Bocaue, Bulacan"],
    program: programRef("bsis", "BSIS"),
    skills: [skill("communication", "Communication")],
    yearLevel: 4,
    ...overrides,
  }) satisfies DiscoveryProfile;

const basePosting = (overrides: Partial<DiscoveryPostingRecord> = {}) =>
  ({
    allowanceCategory: "with_allowance",
    allowanceCentavos: 10_000,
    allowReapply: true,
    branches: [],
    capacity: 2,
    company: {
      address: "Bocaue, Bulacan",
      description: "Company description",
      industry: "Technology",
      name: "Company",
      slug: "company",
      verified: true,
      website: null,
    },
    deadline: "2027-06-01",
    description: "Posting description",
    eligibleAllPrograms: false,
    expectedStartDate: "2027-06-01",
    id: "posting-1",
    location: "Bocaue, Bulacan",
    preferredSkills: [skill("teamwork", "Teamwork")],
    programs: [programRef("bsis", "BSIS")],
    publishedAt: "2027-01-01T00:00:00.000Z",
    qualifications: "Qualifications",
    remainingSlots: 1,
    requiredSkills: [skill("communication", "Communication")],
    responsibilities: "Responsibilities",
    schedule: "8am-5pm",
    slug: "posting-1",
    title: "Intern",
    workArrangement: "onsite",
    ...overrides,
  }) satisfies DiscoveryPostingRecord;

describe("prepared discovery profiles", () => {
  it("keeps results stable across repeated calls with one profile object", () => {
    const profile = baseProfile();
    const posting = basePosting();

    const firstMatch = matchPosting(profile, posting);
    const secondMatch = matchPosting(profile, posting);
    const firstEligibility = eligibilityFor(profile, posting);
    const secondEligibility = eligibilityFor(profile, posting);
    const firstDiscovered = toDiscoveredPosting(posting, profile);
    const secondDiscovered = toDiscoveredPosting(posting, profile);

    expect(secondMatch).toStrictEqual(firstMatch);
    expect(secondEligibility).toStrictEqual(firstEligibility);
    expect(secondDiscovered).toStrictEqual(firstDiscovered);
    expect(secondDiscovered.matching.score).toBeCloseTo(
      discoveryMatchWeights.location +
        discoveryMatchWeights.program +
        discoveryMatchWeights.skills
    );
  });

  it("refreshes cached array data when mutable lists change", () => {
    const skills = [skill("communication", "Communication")];
    const preferredLocations = ["Bocaue, Bulacan"];
    const bookmarkedPostingSlugs: string[] = [];

    const profile = baseProfile({
      bookmarkedPostingSlugs,
      preferredLocations,
      skills,
    });

    const posting = basePosting();

    expect(matchPosting(profile, posting).matchedSkills).toStrictEqual([
      "Communication",
    ]);

    skills.push(skill("teamwork", "Teamwork"));
    expect(matchPosting(profile, posting).matchedSkills).toStrictEqual([
      "Communication",
      "Teamwork",
    ]);

    preferredLocations.push("Manila");

    const postingInManila = basePosting({
      location: "Manila",
      preferredSkills: [],
      requiredSkills: [],
    });

    expect(matchPosting(profile, postingInManila).reasons).toContainEqual({
      code: "preferred_location",
      location: "Manila",
    });

    bookmarkedPostingSlugs.push(posting.slug);
    expect(toDiscoveredPosting(posting, profile).saved).toBeTruthy();
  });

  it("refreshes cached eligibility when applications or flags change", () => {
    const applications: ApplicationAttempt[] = [];
    const profile = baseProfile({ applications });
    const posting = basePosting();

    expect(eligibilityFor(profile, posting).eligible).toBeTruthy();

    const application = {
      postingSlug: posting.slug,
      slug: "application-1",
      status: "submitted",
    };

    applications.push(application);

    expect(eligibilityFor(profile, posting).problems).toContainEqual(
      expect.objectContaining({
        actionHref: "/student/applications/application-1",
        code: "ongoing_application",
      })
    );

    application.status = "rejected";
    profile.hasResume = false;

    expect(
      eligibilityFor(profile, posting).problems.map((problem) => problem.code)
    ).toStrictEqual(["missing_resume"]);
  });

  it("refreshes cached program fields when the program object changes", () => {
    const program = programRef("bsis", "BSIS");
    const profile = baseProfile({ program });
    const posting = basePosting();

    expect(matchPosting(profile, posting).reasons).toContainEqual({
      code: "program_match",
      program: "BSIS",
    });

    program.abbreviation = "BSIS-NEW";
    program.ojtStartYear = 5;

    expect(matchPosting(profile, posting).reasons).toContainEqual({
      code: "program_match",
      program: "BSIS-NEW",
    });
    expect(
      eligibilityFor(profile, posting).problems.find(
        (problem) => problem.code === "below_start_year"
      )?.facts
    ).toStrictEqual({
      ownProgram: null,
      postingPrograms: null,
      startYear: 5,
      yearLevel: 4,
    });
  });

  it("refreshes cached program matching when the program slug changes", () => {
    const program = programRef("bsis", "BSIS");
    const profile = baseProfile({ program });
    const posting = basePosting();

    expect(
      matchPosting(profile, posting).reasons.some(
        (reason) => reason.code === "program_match"
      )
    ).toBeTruthy();

    program.slug = "bsa";

    expect(
      matchPosting(profile, posting).reasons.some(
        (reason) => reason.code === "program_match"
      )
    ).toBeFalsy();
    expect(eligibilityFor(profile, posting).problems).toContainEqual(
      expect.objectContaining({ code: "program_mismatch" })
    );
  });
});

describe("schedule category caching", () => {
  it("keeps schedule categories exact across repeated calls", () => {
    const cases = [
      ["8am-5pm", "full_day"],
      ["8am-12pm", "half_day"],
      ["half-day", "half_day"],
      ["full day", "full_day"],
      ["flexible", "other"],
      ["8:00 AM to 12:00 NN", "half_day"],
      ["12:00 NN to 1:00 PM", "half_day"],
    ] as const;

    for (const [schedule, expected] of cases) {
      expect(scheduleCategoryOf(schedule)).toBe(expected);
      expect(scheduleCategoryOf(schedule)).toBe(expected);
    }
  });
});
