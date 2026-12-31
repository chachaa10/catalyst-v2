import { describe, expect, it } from "vite-plus/test";

import { sortDiscoveredPostings } from "./discovery";
import type { DiscoveredPosting } from "./discovery";

const discoveredPosting = (
  slug: string,
  overrides: {
    deadline?: string;
    eligible?: boolean;
    score?: number;
  } = {}
) =>
  ({
    allowanceCategory: null,
    allowanceCentavos: null,
    allowanceContext: "",
    allowReapply: true,
    branches: [],
    capacity: 1,
    company: {
      address: "Bocaue, Bulacan",
      description: null,
      industry: "Technology",
      name: "Company",
      slug: "company",
      verified: true,
      website: null,
    },
    deadline: overrides.deadline ?? "2027-02-01",
    department: null,
    description: "Role",
    documents: {
      endorsement: { label: "Endorsement", note: "Note", required: true },
      resume: { label: "Resume", note: "Note", required: true },
    },
    eligibleAllPrograms: false,
    eligibility: { eligible: overrides.eligible ?? true, problems: [] },
    expectedStartDate: null,
    id: slug,
    location: "Bocaue, Bulacan",
    matching: {
      matchedSkills: [],
      missingSkills: { preferred: [], required: [] },
      otherSkills: [],
      reasons: [],
      score: overrides.score ?? 0.5,
    },
    preferredSkills: [],
    programs: [],
    publishedAt: null,
    qualifications: null,
    remainingSlots: 1,
    requiredSkills: [],
    responsibilities: null,
    saved: false,
    schedule: null,
    scheduleCategory: "other",
    slug,
    title: "Role",
    workArrangement: "onsite",
  }) satisfies DiscoveredPosting;

const slugsOf = (items: readonly DiscoveredPosting[]) =>
  items.map((item) => item.slug);

describe("discovery ranking ties", () => {
  it("ranks equal scores by the earliest deadline", () => {
    const sorted = sortDiscoveredPostings(
      [
        discoveredPosting("later", { deadline: "2027-03-01", score: 0.5 }),
        discoveredPosting("earlier", { deadline: "2027-02-01", score: 0.5 }),
      ],
      "match",
      "all"
    );

    expect(slugsOf(sorted)).toStrictEqual(["earlier", "later"]);
  });

  it("ranks equal scores and deadlines by posting slug", () => {
    const sorted = sortDiscoveredPostings(
      [
        discoveredPosting("zulu", { deadline: "2027-02-01", score: 0.5 }),
        discoveredPosting("alpha", { deadline: "2027-02-01", score: 0.5 }),
        discoveredPosting("bravo", { deadline: "2027-02-01", score: 0.5 }),
      ],
      "match",
      "all"
    );

    expect(slugsOf(sorted)).toStrictEqual(["alpha", "bravo", "zulu"]);
  });

  it("keeps the original order when score, deadline and slug are equal", () => {
    const first = discoveredPosting("same", {
      deadline: "2027-02-01",
      score: 0.5,
    });

    const second = discoveredPosting("same", {
      deadline: "2027-02-01",
      score: 0.5,
    });

    expect(
      slugsOf(sortDiscoveredPostings([first, second], "match", "all"))
    ).toStrictEqual(["same", "same"]);
  });

  it("ranks eligible postings before ineligible postings on the recommended tab", () => {
    const sorted = sortDiscoveredPostings(
      [
        discoveredPosting("eligible-lower", { eligible: true, score: 0.3 }),
        discoveredPosting("ineligible-higher", { eligible: false, score: 0.9 }),
      ],
      "match",
      "recommended"
    );

    expect(slugsOf(sorted)).toStrictEqual([
      "eligible-lower",
      "ineligible-higher",
    ]);
  });

  it("sorts higher scores before lower scores", () => {
    const sorted = sortDiscoveredPostings(
      [
        discoveredPosting("lower", { score: 0.4 }),
        discoveredPosting("higher", { score: 0.9 }),
      ],
      "match",
      "all"
    );

    expect(slugsOf(sorted)).toStrictEqual(["higher", "lower"]);
  });
});
