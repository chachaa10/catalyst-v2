import type { Actor } from "@catalyst-v2/core/identity";
import {
  countSavedSearchPreviews,
  createSavedSearch,
  defaultDiscoveryCriteria,
  discoverPostings,
} from "@catalyst-v2/core/internships";
import type { Database } from "@catalyst-v2/db";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * 86_400_000);

const titleOf = (slug: string) =>
  slug
    .split("-")
    .map((part) => `${part.slice(0, 1).toUpperCase()}${part.slice(1)}`)
    .join(" ");

const studentActor = (
  user: { id: bigint; slug: string },
  institutionId: bigint
) =>
  ({
    assignmentId: user.slug,
    role: "student",
    scopeId: String(institutionId),
    scopeType: "institution",
    userId: String(user.id),
  }) satisfies Actor;

const ensureSkill = async (
  db: Database,
  slug: string,
  options: { archivedAt?: Date } = {}
) =>
  await db.orm.public.Skill.upsert({
    create: {
      archivedAt: options.archivedAt ?? null,
      name: titleOf(slug),
      slug,
    },
    update: {},
    conflictOn: ["slug"],
  });

const createPosting = async (
  db: Database,
  input: {
    companyId: bigint;
    createdById: bigint;
    deadline: string;
    description: string;
    now: Date;
    programId: bigint;
    qualifications?: string | undefined;
    responsibilities?: string | undefined;
    skills?: readonly bigint[];
    slug: string;
    title: string;
  }
) => {
  const posting = await db.orm.public.Posting.create({
    allowanceCategory: "to_be_discussed",
    allowReapply: true,
    applicationRequirements: null,
    archivedAt: null,
    availableSlots: 2,
    branchBased: false,
    companyId: input.companyId,
    createdById: input.createdById,
    currentVersionNo: 1,
    deadline: input.deadline,
    description: input.description,
    eligibleAllPrograms: false,
    location: "Bocaue, Bulacan",
    positionTitle: input.title,
    publishedAt: input.now,
    qualifications: input.qualifications ?? null,
    recordVersion: 1,
    responsibilities: input.responsibilities ?? null,
    slug: input.slug,
    status: "published",
    workArrangement: "onsite",
  });

  await db.orm.public.PostingProgram.create({
    postingId: posting.id,
    programId: input.programId,
  });

  await Promise.all(
    (input.skills ?? []).map(
      async (skillId) =>
        await db.orm.public.PostingSkill.create({
          postingId: posting.id,
          skillId,
          skillType: "required",
        })
    )
  );

  return posting;
};

const queryWith = (q: string) => ({
  ...defaultDiscoveryCriteria,
  page: 1,
  posting: null,
  q,
  savedSearch: null,
  tab: "all" as const,
});

const seedSearchFixture = async (db: Database) => {
  const { institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

  const admin = await db.orm.public.User.where({ slug: "test-admin" }).first();

  if (admin === null) {
    throw new Error("Missing test admin");
  }

  const now = new Date();

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "SEARCH-2026-1",
    endDate: addDays(now, 180).toISOString().slice(0, 10),
    institutionId: institution,
    name: "Search Term",
    semester: "first",
    slug: "search-term",
    startDate: addDays(now, -30).toISOString().slice(0, 10),
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIS",
    institutionId: institution,
    name: "BS Information Systems",
    ojtStartYear: 4,
    requiredHoursDefault: 300,
    slug: "bsis",
    status: "active",
    totalYearLevels: 4,
  });

  const company = await db.orm.public.Company.create({
    address: "Bocaue, Bulacan",
    contactEmail: "recruitment@northstar.test",
    contactPhone: "12345",
    industry: "Technology",
    institutionId: institution,
    registeredName: "Northstar Analytics",
    slug: "northstar-analytics",
    source: "employer_registered",
    status: "verified",
  });

  const [
    communication,
    marketing,
    customerService,
    dataAnalysis,
    humanResources,
    qualityAssurance,
    archivedSkill,
  ] = await Promise.all([
    ensureSkill(db, "communication"),
    ensureSkill(db, "marketing"),
    ensureSkill(db, "customer-service"),
    ensureSkill(db, "data-analysis"),
    ensureSkill(db, "human-resources"),
    ensureSkill(db, "quality-assurance"),
    ensureSkill(db, "secret-archived-skill", { archivedAt: now }),
  ]);

  const deadline = addDays(now, 30).toISOString().slice(0, 10);

  const postings = [
    {
      slug: "marketing-intern",
      title: "Marketing Intern",
      description: "Assist the marketing team with campaign reports.",
      responsibilities: "Coordinate social media posts.",
      qualifications: "Basic reporting skills.",
      skills: [marketing.id, communication.id],
    },
    {
      slug: "client-relations-associate",
      title: "Client Relations Associate",
      description: "Help clients by phone and email.",
      responsibilities: "Resolve complaints and track cases.",
      qualifications: "Help desk experience preferred.",
      skills: [customerService.id, communication.id],
    },
    {
      slug: "data-analyst-intern",
      title: "Data Analyst Intern",
      description: "Build dashboards and weekly reports.",
      responsibilities: "Clean datasets and prepare charts.",
      qualifications: "Data analysis coursework preferred.",
      skills: [dataAnalysis.id, communication.id],
    },
    {
      slug: "people-operations-intern",
      title: "People Operations Intern",
      description:
        "Support recruitment and onboarding records for Business Administration students.",
      responsibilities: "Schedule interviews.",
      qualifications: "Records management basics.",
      skills: [humanResources.id],
    },
    {
      slug: "software-tester",
      title: "Software Tester",
      description: "Test applications and document defects.",
      responsibilities: "Run regression checks.",
      qualifications: "Attention to detail.",
      skills: [qualityAssurance.id],
    },
    {
      slug: "civil-engineering-intern",
      title: "Civil Engineering Intern",
      description: "Assist site inspections.",
      responsibilities: "Read blueprints and measure materials.",
      qualifications: "Civil engineering coursework.",
      skills: [communication.id],
    },
    {
      slug: "separated-words-intern",
      title: "Reporting Intern",
      description: "Collect data. Weekly analysis of sales.",
      responsibilities: "Prepare summaries.",
      skills: [communication.id],
    },
    {
      slug: "archived-skill-intern",
      title: "General Intern",
      description: "Routine office tasks.",
      responsibilities: "Support daily operations.",
      skills: [archivedSkill.id, communication.id],
    },
  ];

  await Promise.all(
    postings.map(
      async (posting) =>
        await createPosting(db, {
          companyId: company.id,
          createdById: admin.id,
          deadline,
          description: posting.description,
          now,
          programId: program.id,
          qualifications: posting.qualifications,
          responsibilities: posting.responsibilities,
          skills: posting.skills,
          slug: posting.slug,
          title: posting.title,
        })
    )
  );

  const user = await db.orm.public.User.create({
    email: "search-student@test.local",
    givenName: "Search",
    institutionId: institution,
    name: "search-student",
    role: "student",
    slug: "search-student",
    status: "active",
    surname: "Student",
  });

  await db.orm.public.StudentProfile.create({
    preferredLocations: "Bocaue, Bulacan",
    studentId: "20267777",
    userId: user.id,
  });

  await db.orm.public.Enrollment.create({
    programId: program.id,
    slug: "enrollment-search-student",
    studentId: user.id,
    termId: term.id,
    yearLevel: 4,
  });

  await db.orm.public.StudentSkill.create({
    skillId: communication.id,
    studentId: user.id,
  });

  return { actor: studentActor(user, institution), db, now };
};

const slugsOf = (result: { items: readonly { slug: string }[] }) =>
  result.items.map((item) => item.slug);

describe("discovery search integration", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("searches title, company, skills, responsibilities and qualifications", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedSearchFixture(db);

      const search = async (q: string) =>
        await run(discoverPostings({ actor, query: queryWith(q) }));

      const title = await search("marketing");
      const company = await search("northstar");
      const skill = await search("human resources");
      const responsibility = await search("blueprints");
      const qualification = await search("attention to detail");

      expect({
        companyHasMarketing: slugsOf(company).includes("marketing-intern"),
        durationOk: title.search.durationMs >= 0,
        mode: title.search.mode,
        qualification: slugsOf(qualification),
        responsibility: slugsOf(responsibility),
        skill: slugsOf(skill),
        title: slugsOf(title),
      }).toStrictEqual({
        companyHasMarketing: true,
        durationOk: true,
        mode: "postgres",
        qualification: ["software-tester"],
        responsibility: ["civil-engineering-intern"],
        skill: ["people-operations-intern"],
        title: ["marketing-intern"],
      });
    });
  });

  it("handles phrases, typos, hyphenated skills, abbreviations and synonyms", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedSearchFixture(db);

      const search = async (q: string) =>
        await run(discoverPostings({ actor, query: queryWith(q) }));

      const phrase = await search('"data analysis"');
      const typo = await search("marketting");
      const hyphenated = await search("data-analysis");
      const spacing = await search("data   analysis");
      const abbreviation = await search("HR");
      const programTerm = await search("BSBA");
      const shortAbbreviation = await search("QA");
      const synonym = await search("customer support");
      const zero = await search("nonexistent zzzzz");

      expect({
        abbreviationHasPeople: slugsOf(abbreviation).includes(
          "people-operations-intern"
        ),
        hyphenatedHasData: slugsOf(hyphenated).includes("data-analyst-intern"),
        phrase: slugsOf(phrase),
        programTermHasPeople: slugsOf(programTerm).includes(
          "people-operations-intern"
        ),
        shortAbbreviationHasTester:
          slugsOf(shortAbbreviation).includes("software-tester"),
        synonymHasClient: slugsOf(synonym).includes(
          "client-relations-associate"
        ),
        typoHasMarketing: slugsOf(typo).includes("marketing-intern"),
      }).toStrictEqual({
        abbreviationHasPeople: true,
        hyphenatedHasData: true,
        phrase: ["data-analyst-intern"],
        programTermHasPeople: true,
        shortAbbreviationHasTester: true,
        synonymHasClient: true,
        typoHasMarketing: true,
      });
      expect(slugsOf(hyphenated)).toStrictEqual(slugsOf(spacing));
      expect({
        candidateCount: zero.search.candidateCount,
        items: zero.items,
        mode: zero.search.mode,
        resultCount: zero.resultCount,
      }).toStrictEqual({
        candidateCount: 0,
        items: [],
        mode: "postgres",
        resultCount: 0,
      });
    });
  });

  it("keeps result counts, pagination and facets consistent without duplicates", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedSearchFixture(db);

      const result = await run(
        discoverPostings({ actor, query: queryWith("intern") })
      );

      const slugs = slugsOf(result);

      expect({
        candidateCount: result.search.candidateCount,
        distinct: new Set(slugs).size,
        facetHasDataAnalysis: result.facets.skills.includes("Data Analysis"),
        mode: result.search.mode,
        page: result.page,
        pageCount: result.pageCount,
        resultCount: result.resultCount,
        slugCount: slugs.length,
      }).toStrictEqual({
        candidateCount: slugs.length,
        distinct: slugs.length,
        facetHasDataAnalysis: true,
        mode: "postgres",
        page: 1,
        pageCount: 1,
        resultCount: slugs.length,
        slugCount: slugs.length,
      });
    });
  });

  it("uses the search path for saved search reruns and keeps criteria live", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedSearchFixture(db);

      const saved = await run(
        createSavedSearch({
          actor,
          criteria: {
            ...defaultDiscoveryCriteria,
            q: "marketing",
            tab: "all",
          },
          name: "Marketing roles",
        })
      );

      const rerun = await run(
        discoverPostings({
          actor,
          query: {
            ...saved.criteria,
            page: 1,
            posting: null,
            savedSearch: saved.key,
            tab: "all",
          },
        })
      );

      expect(rerun.activeSavedSearch?.name).toBe("Marketing roles");
      expect(rerun.search.mode).toBe("postgres");
      expect(slugsOf(rerun)).toStrictEqual(["marketing-intern"]);
    });
  });

  it("counts saved search previews in one batch with the same live counts", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedSearchFixture(db);

      const saved = await Promise.all([
        run(
          createSavedSearch({
            actor,
            criteria: { ...defaultDiscoveryCriteria, tab: "all" },
            name: "All roles",
          })
        ),
        run(
          createSavedSearch({
            actor,
            criteria: {
              ...defaultDiscoveryCriteria,
              q: "marketing",
              tab: "all",
            },
            name: "Marketing roles",
          })
        ),
        run(
          createSavedSearch({
            actor,
            criteria: {
              ...defaultDiscoveryCriteria,
              q: "nonexistent zzzzz",
              tab: "recommended",
            },
            name: "Empty search",
          })
        ),
        run(
          createSavedSearch({
            actor,
            criteria: {
              ...defaultDiscoveryCriteria,
              location: "Bocaue, Bulacan",
              skills: ["communication"],
              tab: "all",
            },
            name: "Communication roles in Bocaue",
          })
        ),
        run(
          createSavedSearch({
            actor,
            criteria: {
              ...defaultDiscoveryCriteria,
              closing: "30",
              eligibility: "eligible",
              tab: "recommended",
            },
            name: "Eligible closing soon",
          })
        ),
        run(
          createSavedSearch({
            actor,
            criteria: {
              ...defaultDiscoveryCriteria,
              program: "bsis",
              tab: "all",
            },
            name: "BSIS roles",
          })
        ),
      ]);

      const criteria = saved.map((search) => search.criteria);
      const counts = await run(countSavedSearchPreviews({ actor, criteria }));

      const expected = await Promise.all(
        criteria.map(async (searchCriteria) => {
          const result = await run(
            discoverPostings({
              actor,
              query: {
                ...searchCriteria,
                page: 1,
                posting: null,
                savedSearch: null,
              },
            })
          );

          return result.resultCount;
        })
      );

      expect(counts).toStrictEqual(expected);
      await expect(
        run(countSavedSearchPreviews({ actor, criteria: [] }))
      ).resolves.toStrictEqual([]);
    });
  });

  it("falls back to the old keyword filter and logs when search is unavailable", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedSearchFixture(db);

      const query = queryWith("marketing");
      const normal = await run(discoverPostings({ actor, query }));

      await db.execute(
        db.raw.sql`
          ALTER TABLE public.posting_search_documents
          RENAME TO posting_search_documents_off
        `
          .affectedCount()
          .build()
      );

      const fallback = await run(discoverPostings({ actor, query }));

      expect(normal.search.mode).toBe("postgres");
      expect(fallback.search.mode).toBe("fallback");
      expect(fallback.search.candidateCount).toBeNull();
      expect(slugsOf(fallback)).toStrictEqual(slugsOf(normal));
    });
  });
});
