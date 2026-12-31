import { describe, expect, it } from "vite-plus/test";

import {
  discoveryMatchWeights,
  matchPosting,
  parseDiscoveryMatchWeights,
} from "./discovery";
import type {
  DiscoveryMatchWeights,
  DiscoveryProfile,
  MatchReason,
  ProgramRef,
  SkillRef,
} from "./discovery";
import {
  programJobSkillMatches,
  programJobSkills,
} from "./program-skill-matches";

const skill = (slug: string, name: string, archived = false) =>
  ({
    archived,
    name,
    slug,
  }) satisfies SkillRef;

const programRef = (slug: string, abbreviation: string) =>
  ({
    abbreviation,
    name: `${abbreviation} Program`,
    ojtStartYear: 4,
    slug,
  }) satisfies ProgramRef;

const baseProfile = (overrides: Partial<DiscoveryProfile> = {}) =>
  ({
    activeEnrolled: true,
    applications: [],
    bookmarkedPostingSlugs: [],
    hasResume: true,
    ongoingPlacement: false,
    preferredLocations: [],
    program: programRef("bsis", "BSIS"),
    skills: [],
    yearLevel: 4,
    ...overrides,
  }) satisfies DiscoveryProfile;

const emptySkills: readonly SkillRef[] = [];

const basePosting = {
  branches: [],
  eligibleAllPrograms: false,
  location: "Bocaue, Bulacan",
  preferredSkills: emptySkills,
  programs: [programRef("bsis", "BSIS")],
  requiredSkills: emptySkills,
};

const reasonCodes = (reasons: readonly MatchReason[]) =>
  reasons.map((reason) => reason.code);

const programSlugs = [
  "bsa",
  "bsais",
  "bsat",
  "bsba",
  "bsce",
  "bscrim",
  "bael",
  "bshm",
  "bsis",
  "bspsych",
  "beed",
  "bsed",
  "bped",
] as const;

describe("job matching reasons and scoring", () => {
  it("scores program and general skills when the student has not listed them", () => {
    const result = matchPosting(baseProfile(), {
      ...basePosting,
      requiredSkills: [skill("sql", "SQL")],
    });

    expect(result.score).toBeCloseTo(0.8);
    expect(result.matchedSkills).toStrictEqual([]);
    expect(result.reasons).toContainEqual({
      code: "program_job_skills",
      program: "BSIS",
      skills: ["SQL"],
    });
    expect(
      result.missingSkills.required.map((item) => item.slug)
    ).toStrictEqual(["sql"]);
  });

  it("keeps listed skill matches explicit and separates unrelated skills", () => {
    const result = matchPosting(
      baseProfile({
        skills: [skill("advanced-excel", "Advanced Excel")],
      }),
      {
        ...basePosting,
        preferredSkills: [
          skill("advanced-excel", "Advanced Excel"),
          skill("welding", "Welding"),
        ],
      }
    );

    expect(result.matchedSkills).toStrictEqual(["Advanced Excel"]);
    expect(result.reasons).toContainEqual({
      code: "matched_skills",
      skills: ["Advanced Excel"],
    });
    expect(result.reasons).toContainEqual({
      code: "other_skills",
      skills: ["Welding"],
    });
    expect(
      result.reasons.some(
        (reason) =>
          reason.code === "program_job_skills" &&
          reason.skills.includes("Advanced Excel")
      )
    ).toBeFalsy();
    expect(
      result.missingSkills.preferred.map((item) => item.slug)
    ).toStrictEqual(["welding"]);
  });

  it("uses program skills only when the student has a program", () => {
    const result = matchPosting(baseProfile({ program: null }), {
      ...basePosting,
      programs: [],
      requiredSkills: [skill("sql", "SQL")],
    });

    expect(result.score).toBe(0);
    expect(result.reasons).toContainEqual({
      code: "other_skills",
      skills: ["SQL"],
    });
    expect(
      result.missingSkills.required.map((item) => item.slug)
    ).toStrictEqual(["sql"]);
  });

  it("reports all-program postings and credits program compatibility", () => {
    const result = matchPosting(baseProfile(), {
      ...basePosting,
      eligibleAllPrograms: true,
      programs: [],
    });

    expect(result.score).toBeCloseTo(0.4);
    expect(result.reasons).toContainEqual({ code: "all_programs" });
  });

  it("reports a matching program for the student", () => {
    const result = matchPosting(baseProfile(), basePosting);

    expect(result.score).toBeCloseTo(0.4);
    expect(result.reasons).toContainEqual({
      code: "program_match",
      program: "BSIS",
    });
  });

  it("does not report program compatibility for a missing program", () => {
    const result = matchPosting(
      baseProfile({
        preferredLocations: ["Bocaue"],
        program: null,
        skills: [skill("communication", "Communication")],
      }),
      {
        ...basePosting,
        requiredSkills: [skill("communication", "Communication")],
      }
    );

    expect(result.score).toBeCloseTo(0.4 + 0.2);
    expect(reasonCodes(result.reasons)).toStrictEqual([
      "matched_skills",
      "preferred_location",
    ]);
  });

  it("reports preferred locations from branches and posting location", () => {
    const branchResult = matchPosting(
      baseProfile({ preferredLocations: ["Bocaue"] }),
      {
        ...basePosting,
        branches: [
          {
            accepting: false,
            address: "Bocaue, Bulacan",
            id: "1",
            locationId: "1",
            target: 1,
          },
          {
            accepting: true,
            address: "Malolos, Bulacan",
            id: "2",
            locationId: "2",
            target: 1,
          },
        ],
        location: "Bocaue, Bulacan",
      }
    );

    expect(branchResult.reasons).not.toContainEqual(
      expect.objectContaining({ code: "preferred_location" })
    );
    expect(branchResult.score).toBeCloseTo(0.4);

    const locationResult = matchPosting(
      baseProfile({ preferredLocations: ["Bocaue"] }),
      basePosting
    );

    expect(locationResult.reasons).toContainEqual({
      code: "preferred_location",
      location: "Bocaue",
    });
    expect(locationResult.score).toBeCloseTo(0.6);
  });

  it("omits location credit when the student has no preferred location", () => {
    const result = matchPosting(baseProfile(), basePosting);

    expect(result.score).toBeCloseTo(0.4);
    expect(reasonCodes(result.reasons)).not.toContain("preferred_location");
  });

  it("separates required and preferred gaps and puts program and general skills first", () => {
    const result = matchPosting(
      baseProfile({
        skills: [skill("advanced-excel", "Advanced Excel")],
      }),
      {
        ...basePosting,
        preferredSkills: [
          skill("welding", "Welding"),
          skill("teamwork", "Teamwork"),
        ],
        requiredSkills: [
          skill("welding", "Welding"),
          skill("sql", "SQL"),
          skill("advanced-excel", "Advanced Excel"),
        ],
      }
    );

    expect(
      result.missingSkills.required.map((item) => item.slug)
    ).toStrictEqual(["sql", "welding"]);
    expect(
      result.missingSkills.preferred.map((item) => item.slug)
    ).toStrictEqual(["teamwork", "welding"]);
  });

  it("uses general work skills to prioritize gaps when the program is missing", () => {
    const result = matchPosting(baseProfile({ program: null }), {
      ...basePosting,
      programs: [],
      requiredSkills: [
        skill("welding", "Welding"),
        skill("communication", "Communication"),
        skill("customer-service", "Customer service"),
      ],
    });

    expect(
      result.missingSkills.required.map((item) => item.slug)
    ).toStrictEqual(["communication", "customer-service", "welding"]);
  });

  it("gives no credit for archived catalog skills", () => {
    const result = matchPosting(
      baseProfile({
        skills: [skill("welding", "Welding", true)],
      }),
      {
        ...basePosting,
        preferredSkills: [skill("welding", "Welding", true)],
        requiredSkills: [skill("welding", "Welding", true)],
      }
    );

    expect(result.score).toBeCloseTo(0.4);
    expect({
      matchedSkills: result.matchedSkills,
      otherSkills: result.otherSkills,
      missingRequired: result.missingSkills.required,
      missingPreferred: result.missingSkills.preferred,
      reasonCodes: reasonCodes(result.reasons),
    }).toStrictEqual({
      matchedSkills: [],
      otherSkills: [],
      missingRequired: [],
      missingPreferred: [],
      reasonCodes: ["program_match"],
    });
  });

  it("treats an archived student skill as not listed", () => {
    const result = matchPosting(
      baseProfile({
        program: null,
        skills: [skill("welding", "Welding", true)],
      }),
      {
        ...basePosting,
        programs: [],
        requiredSkills: [skill("welding", "Welding")],
      }
    );

    expect(result.score).toBe(0);
    expect(result.matchedSkills).toStrictEqual([]);
    expect(result.otherSkills).toStrictEqual(["Welding"]);
    expect(
      result.missingSkills.required.map((item) => item.slug)
    ).toStrictEqual(["welding"]);
  });

  it("matches unknown skill slugs exactly and never throws", () => {
    const result = matchPosting(
      baseProfile({
        program: null,
        skills: [skill("custom-tool", "Custom tool")],
      }),
      {
        ...basePosting,
        programs: [],
        requiredSkills: [skill("custom-tool", "Custom tool")],
      }
    );

    expect(result.score).toBeCloseTo(0.4);
    expect(result.matchedSkills).toStrictEqual(["Custom tool"]);
    expect(result.reasons).toContainEqual({
      code: "matched_skills",
      skills: ["Custom tool"],
    });
  });

  it("matches an unknown program by exact slug and falls back to general work skills", () => {
    const result = matchPosting(
      baseProfile({ program: programRef("unknown-program", "UP") }),
      {
        ...basePosting,
        programs: [programRef("unknown-program", "UP")],
        requiredSkills: [skill("communication", "Communication")],
      }
    );

    expect(result.score).toBeCloseTo(0.8);
    expect(result.reasons).toContainEqual({
      code: "program_match",
      program: "UP",
    });
    expect(result.reasons).toContainEqual({
      code: "program_job_skills",
      program: "UP",
      skills: ["Communication"],
    });
  });

  it("does not credit a known program mapping for an unknown program slug", () => {
    const result = matchPosting(
      baseProfile({ program: programRef("unknown-program", "UP") }),
      {
        ...basePosting,
        programs: [programRef("unknown-program", "UP")],
        requiredSkills: [skill("sql", "SQL")],
      }
    );

    expect(result.score).toBeCloseTo(0.4);
    expect(result.reasons).toContainEqual({
      code: "other_skills",
      skills: ["SQL"],
    });
  });

  it("uses configured weights when provided", () => {
    const weights: DiscoveryMatchWeights = {
      location: 0.5,
      program: 0.25,
      skills: 0.25,
    };

    const result = matchPosting(
      baseProfile({
        preferredLocations: ["Bocaue"],
        skills: [skill("communication", "Communication")],
      }),
      {
        ...basePosting,
        requiredSkills: [skill("communication", "Communication")],
      },
      weights
    );

    expect(result.score).toBeCloseTo(1);
  });
});

describe("matching weights parsing", () => {
  it("uses the documented defaults when settings are absent or invalid", () => {
    expect(
      [
        {},
        { location: 0.2, program: null, skills: 0.4 },
        { location: -0.2, program: 0.8, skills: 0.4 },
        { location: 0.2, program: 0.4, skills: 0.5 },
        { location: 0, program: 0, skills: 0 },
        { location: Number.NaN, program: 0.4, skills: 0.4 },
        { location: 0.2, program: 0.4 },
      ].map((values) => parseDiscoveryMatchWeights(values))
    ).toStrictEqual(Array.from({ length: 7 }, () => discoveryMatchWeights));
  });

  it("accepts valid matching weight settings", () => {
    expect(
      parseDiscoveryMatchWeights({
        location: 0.5,
        program: 0.25,
        skills: 0.25,
      })
    ).toStrictEqual({ location: 0.5, program: 0.25, skills: 0.25 });
  });
});

describe("realistic profiles across all 13 programs", () => {
  it.each(programSlugs)(
    "ranks a realistic %s profile with plain reasons",
    (programSlug) => {
      const abbreviation = programSlug.toUpperCase();
      const program = programRef(programSlug, abbreviation);
      const [specificSkillSlug = ""] = programJobSkillMatches[programSlug];
      const specificSkillName = `${specificSkillSlug} skill`;

      const result = matchPosting(
        baseProfile({
          preferredLocations: ["Bocaue, Bulacan"],
          program,
          skills: [
            skill("communication", "Communication"),
            skill(specificSkillSlug, specificSkillName),
          ],
        }),
        {
          ...basePosting,
          programs: [program],
          requiredSkills: [
            skill(specificSkillSlug, specificSkillName),
            skill("communication", "Communication"),
          ],
          preferredSkills: [skill("teamwork", "Teamwork")],
        }
      );

      expect(result.score).toBeCloseTo(1);
      expect({
        reasons: result.reasons,
        requiredGaps: result.missingSkills.required.map((item) => item.slug),
        preferredGaps: result.missingSkills.preferred.map((item) => item.slug),
        hasProgramSkill:
          programJobSkills(programSlug).includes(specificSkillSlug),
      }).toStrictEqual({
        reasons: [
          { code: "program_match", program: abbreviation },
          {
            code: "matched_skills",
            skills: ["Communication", specificSkillName],
          },
          {
            code: "program_job_skills",
            program: abbreviation,
            skills: ["Teamwork"],
          },
          {
            code: "preferred_location",
            location: "Bocaue, Bulacan",
          },
        ],
        requiredGaps: [],
        preferredGaps: ["teamwork"],
        hasProgramSkill: true,
      });
    }
  );
});
