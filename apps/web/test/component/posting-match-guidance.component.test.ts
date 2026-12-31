import { render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vite-plus/test";

import PostingDetail from "../../src/lib/features/jobs/posting-detail.svelte";
import type { DiscoveredPostingView } from "../../src/lib/features/student/recruitment/shared/application-copy.ts";

vi.mock(import("@hugeicons/svelte"), () => ({
  HugeiconsIcon: () => ({}),
}));

const posting = (overrides: Partial<DiscoveredPostingView["matching"]> = {}) =>
  ({
    allowanceCategory: null,
    allowanceCentavos: null,
    allowanceContext: "",
    allowReapply: true,
    branches: [],
    capacity: 1,
    company: {
      address: "Bocaue, Bulacan",
      description: "A verified company.",
      industry: "Technology",
      name: "Example Company",
      slug: "example-company",
      verified: true,
      website: null,
    },
    deadline: "2027-02-01",
    department: null,
    description: "Build reliable software.",
    documents: {
      endorsement: {
        label: "Endorsement letter",
        note: "The school requires an endorsement letter.",
        required: true,
      },
      resume: {
        label: "Resume",
        note: "Attach your resume.",
        required: true,
      },
    },
    eligibleAllPrograms: false,
    eligibility: { eligible: true, problems: [] },
    expectedStartDate: null,
    id: "example-posting-id",
    location: "Bocaue, Bulacan",
    matching: {
      matchedSkills: ["Communication"],
      missingSkills: {
        preferred: [{ name: "Teamwork", slug: "teamwork" }],
        required: [{ name: "SQL", slug: "sql" }],
      },
      otherSkills: ["Welding"],
      reasons: [
        { code: "program_match", text: "For your BSIS program" },
        { code: "matched_skills", text: "Matches your skills: Communication" },
        { code: "other_skills", text: "Other skills mentioned: Welding" },
        {
          code: "preferred_location",
          text: "In your preferred location: Bocaue",
        },
      ],
      score: 0.912345,
      ...overrides,
    },
    preferredSkills: [{ name: "Teamwork", slug: "teamwork" }],
    programs: [
      {
        abbreviation: "BSIS",
        name: "BS Information Systems",
        ojtStartYear: 4,
        slug: "bsis",
      },
    ],
    publishedAt: "2027-01-01T00:00:00.000Z",
    qualifications: null,
    remainingSlots: 1,
    requiredSkills: [{ name: "Communication", slug: "communication" }],
    responsibilities: null,
    saved: false,
    schedule: null,
    scheduleCategory: "other",
    slug: "example-posting",
    title: "Software Intern",
    workArrangement: "onsite",
  }) satisfies DiscoveredPostingView;

const renderDetail = (
  overrides: Partial<DiscoveredPostingView["matching"]> = {}
) =>
  render(PostingDetail, {
    props: {
      bookmarkAction: "/student/postings/example-posting?/toggleBookmark",
      companyHref: "/student/companies/example-company",
      posting: posting(overrides),
    },
  });

describe("posting match guidance", () => {
  it("shows plain language match reasons and keeps the score hidden", () => {
    const view = renderDetail();
    const text = view.container.textContent ?? "";

    const expected = [
      "Why this matches",
      "For your BSIS program",
      "Matches your skills: Communication",
      "Other skills mentioned: Welding",
      "In your preferred location: Bocaue",
    ];

    expect(
      expected.every((item) => screen.queryByText(item) !== null)
    ).toBeTruthy();
    expect(text).not.toContain("0.912345");
    expect(text.toLowerCase()).not.toContain("score");
  });

  it("shows separate required and preferred missing skill guidance without blocking", () => {
    const view = renderDetail();
    const text = view.container.textContent ?? "";

    expect(text).toContain("Skills to add to your profile");
    expect(text).toContain("This does not block your application.");
    expect(text).toContain("Required skills");
    expect(text).toContain("Preferred skills");
  });

  it("lists missing gap skills and keeps Apply available", () => {
    const view = renderDetail();
    const text = view.container.textContent ?? "";

    expect(text).toContain("SQL");
    expect(text).toContain("Teamwork");
    expect(screen.getByRole("link", { name: "Apply" })).toBeTruthy();
  });

  it("omits missing skill guidance when there are no gaps", () => {
    renderDetail({
      missingSkills: { preferred: [], required: [] },
    });

    expect(screen.queryByText("Skills to add to your profile")).toBeNull();
  });
});
