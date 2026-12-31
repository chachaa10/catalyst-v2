import {
  discoveryMatchWeights,
  filterDiscoveredPostings,
  sortDiscoveredPostings,
  toDiscoveredPosting,
} from "../packages/core/src/modules/internships/domain/discovery.ts";
import type {
  DiscoveryCriteria,
  DiscoveryPostingRecord,
  DiscoveryProfile,
  ProgramRef,
  SkillRef,
} from "../packages/core/src/modules/internships/domain/discovery.ts";
import {
  generalJobSkills,
  programJobSkillMatches,
} from "../packages/core/src/modules/internships/domain/program-skill-matches.ts";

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
] as const satisfies readonly (keyof typeof programJobSkillMatches)[];

const argValue = (name: string, fallback: number) => {
  const prefix = `--${name}=`;
  const raw = process.argv.find((value) => value.startsWith(prefix));

  if (raw === undefined) {
    return fallback;
  }

  const parsed = Number(raw.slice(prefix.length));

  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
};

const postingCount = argValue("postings", 1000);
const profileCount = argValue("profiles", 13);
const runs = argValue("runs", 15);
const warmupRuns = 3;

const criteria: DiscoveryCriteria = {
  allowance: "all",
  closing: "any",
  eligibility: "all",
  industry: "all",
  location: "",
  program: "all",
  q: "",
  schedule: "all",
  skills: [],
  sort: "match",
  startFrom: "",
  startTo: "",
  tab: "recommended",
};

const locations = [
  "Bocaue, Bulacan",
  "Malolos, Bulacan",
  "San Jose del Monte, Bulacan",
  "Manila",
  "Quezon City",
];

const programRefOf = (slug: string) =>
  ({
    abbreviation: slug.toUpperCase(),
    name: `${slug.toUpperCase()} Program`,
    ojtStartYear: 4,
    slug,
  }) satisfies ProgramRef;

const skillOf = (slug: string) =>
  ({
    name: slug
      .split("-")
      .map((part) => `${part.slice(0, 1).toUpperCase()}${part.slice(1)}`)
      .join(" "),
    slug,
  }) satisfies SkillRef;

const profileOf = (index: number) => {
  const programSlug = programSlugs[index % programSlugs.length] ?? "bsis";
  const specific = programJobSkillMatches[programSlug] ?? [];

  const selected = [
    specific[index % Math.max(1, specific.length)],
    generalJobSkills[index % generalJobSkills.length],
    specific[(index * 3 + 1) % Math.max(1, specific.length)],
  ].filter((value): value is string => value !== undefined);

  const unique = [...new Set(selected)];

  return {
    activeEnrolled: true,
    applications: [],
    bookmarkedPostingSlugs: [],
    hasResume: true,
    ongoingPlacement: false,
    preferredLocations: [locations[index % locations.length] ?? locations[0]],
    program: programRefOf(programSlug),
    skills: unique.map(skillOf),
    yearLevel: 4,
  } satisfies DiscoveryProfile;
};

const postingOf = (index: number) => {
  const programSlug = programSlugs[index % programSlugs.length] ?? "bsis";
  const specific = programJobSkillMatches[programSlug] ?? [];

  const requiredSlugs = [
    specific[index % Math.max(1, specific.length)],
    generalJobSkills[(index * 2) % generalJobSkills.length],
  ].filter((value): value is string => value !== undefined);

  const preferredSlug =
    generalJobSkills[(index * 5 + 1) % generalJobSkills.length];

  const day = String((index % 27) + 1).padStart(2, "0");
  const month = String((index % 11) + 1).padStart(2, "0");
  const eligibleAllPrograms = index % 17 === 0;

  return {
    allowanceCategory: index % 3 === 0 ? "with_allowance" : "to_be_discussed",
    allowanceCentavos: index % 3 === 0 ? 10_000n : null,
    allowReapply: true,
    branches: [],
    capacity: 3,
    company: {
      address: locations[index % locations.length] ?? "Manila",
      description: "Seeded company for discovery timing.",
      industry: index % 2 === 0 ? "Technology" : "Business Services",
      name: `Seed Company ${index % 50}`,
      slug: `seed-company-${index % 50}`,
      verified: true,
      website: null,
    },
    deadline: `2027-${month}-${day}`,
    description: "Seeded internship posting for reproducible measurement.",
    eligibleAllPrograms,
    expectedStartDate: "2027-06-01",
    id: String(index + 1),
    location: locations[index % locations.length] ?? "Manila",
    preferredSkills:
      preferredSlug === undefined ? [] : [skillOf(preferredSlug)],
    programs: eligibleAllPrograms
      ? []
      : [
          programRefOf(
            programSlugs[(index + 1) % programSlugs.length] ?? programSlug
          ),
          programRefOf(programSlug),
        ],
    publishedAt: `2027-01-${day}T00:00:00.000Z`,
    qualifications: "Seeded qualifications.",
    remainingSlots: 3,
    requiredSkills: [...new Set(requiredSlugs)].map(skillOf),
    responsibilities: "Seeded responsibilities.",
    schedule: "8am-5pm",
    slug: `seed-posting-${String(index).padStart(4, "0")}`,
    title: `Seed Intern ${index % 100}`,
    workArrangement: "onsite",
  } satisfies DiscoveryPostingRecord;
};

const postings: DiscoveryPostingRecord[] = [];

for (let index = 0; index < postingCount; index += 1) {
  postings.push(postingOf(index));
}

const profiles: DiscoveryProfile[] = [];

for (let index = 0; index < profileCount; index += 1) {
  profiles.push(profileOf(index));
}

const measure = () => {
  const start = performance.now();
  let scored = 0;

  for (const profile of profiles) {
    const items = postings.map((posting) =>
      toDiscoveredPosting(posting, profile, discoveryMatchWeights)
    );

    const filtered = filterDiscoveredPostings(items, criteria, "2027-01-01");
    const sorted = sortDiscoveredPostings(filtered, "match", "recommended");

    scored += sorted.length;
  }

  return { elapsed: performance.now() - start, scored };
};

for (let index = 0; index < warmupRuns; index += 1) {
  measure();
}

const samples: number[] = [];
let scored = 0;

for (let index = 0; index < runs; index += 1) {
  const { elapsed, scored: runScored } = measure();
  samples.push(elapsed);
  scored = runScored;
}

const sortedSamples = samples.toSorted((left, right) => left - right);
const median = sortedSamples[Math.floor(sortedSamples.length / 2)] ?? 0;
const best = sortedSamples[0] ?? 0;
const worst = sortedSamples.at(-1) ?? 0;
const average = samples.reduce((sum, value) => sum + value, 0) / runs;
const perProfile = average / profileCount;
const perPosting = average / (postingCount * profileCount);

process.stdout.write(
  `${[
    `Discovery matching baseline`,
    `postings=${postingCount} profiles=${profileCount} runs=${runs}`,
    `scored_results=${scored}`,
    `average_ms=${average.toFixed(2)}`,
    `median_ms=${median.toFixed(2)}`,
    `best_ms=${best.toFixed(2)}`,
    `worst_ms=${worst.toFixed(2)}`,
    `average_ms_per_profile=${perProfile.toFixed(2)}`,
    `average_ms_per_posting_score=${perPosting.toFixed(4)}`,
    `node=${process.version} platform=${process.platform} arch=${process.arch}`,
  ].join("\n")}\n`
);
