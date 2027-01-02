import { describe, expect, it } from "vite-plus/test";

import {
  generalJobSkills,
  jobMatchingSkillsForPrograms,
  programJobSkillMatches,
  programJobSkills,
} from "./program-skill-matches";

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

describe("program skill matches", () => {
  it("covers all seeded programs", () => {
    expect(Object.keys(programJobSkillMatches).toSorted()).toStrictEqual(
      [...programSlugs].toSorted()
    );
  });

  it("gives every program relevant skills and general work skills", () => {
    for (const slug of programSlugs) {
      const skills = programJobSkills(slug);

      expect(programJobSkillMatches[slug].length).toBeGreaterThanOrEqual(15);
      expect(skills).toStrictEqual(
        expect.arrayContaining([...generalJobSkills])
      );
      expect(new Set(skills).size).toBe(skills.length);
    }
  });

  it("combines selected programs without duplicate skills", () => {
    const skills = jobMatchingSkillsForPrograms(["bsa", "bsis"]);

    expect(skills).toStrictEqual(expect.arrayContaining([...generalJobSkills]));
    expect(skills).toStrictEqual(
      expect.arrayContaining(["accounting", "database-basics"])
    );
    expect(new Set(skills).size).toBe(skills.length);
  });

  it("falls back to general work skills for all-program postings", () => {
    expect(jobMatchingSkillsForPrograms([])).toStrictEqual([
      ...generalJobSkills,
    ]);
    expect(programJobSkills("unknown")).toStrictEqual([...generalJobSkills]);
  });

  it("returns stable skill lists across repeated cached lookups", () => {
    for (const slug of programSlugs) {
      const first = programJobSkills(slug);
      const second = programJobSkills(` ${slug.toUpperCase()} `);

      expect(second).toStrictEqual(first);
      expect(programJobSkills(slug)).toStrictEqual(first);
    }

    const combined = jobMatchingSkillsForPrograms(["bsa", "bsis"]);

    expect(jobMatchingSkillsForPrograms([" BSa ", "BSIS"])).toStrictEqual(
      combined
    );
    expect(jobMatchingSkillsForPrograms(["bsa", "bsis"])).toStrictEqual(
      combined
    );
  });
});
