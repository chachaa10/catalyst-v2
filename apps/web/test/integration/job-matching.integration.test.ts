import type { Actor } from "@catalyst-v2/core/identity";
import {
  defaultDiscoveryCriteria,
  discoverPostings,
  discoveryMatchWeightSettingKeys,
  programJobSkillMatches,
} from "@catalyst-v2/core/internships";
import type { Database } from "@catalyst-v2/db";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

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

const abbreviationOf = (slug: string) => slug.toUpperCase();

const titleOf = (slug: string) =>
  slug
    .split("-")
    .map((part) => `${part.slice(0, 1).toUpperCase()}${part.slice(1)}`)
    .join(" ");

const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * 86_400_000);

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
) => {
  const name = titleOf(slug);

  return await db.orm.public.Skill.upsert({
    create: {
      archivedAt: options.archivedAt ?? null,
      name,
      slug,
    },
    update: {},
    conflictOn: ["slug"],
  });
};

const discoveryQuery = (program: string) => ({
  ...defaultDiscoveryCriteria,
  page: 1,
  posting: null,
  program,
  savedSearch: null,
  tab: "all" as const,
});

const seedTermAndCompany = async (db: Database, institutionId: bigint) => {
  const now = new Date();

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "MATCH-2026-1",
    endDate: addDays(now, 180).toISOString().slice(0, 10),
    institutionId,
    name: "Matching Term",
    semester: "first",
    slug: "matching-term",
    startDate: addDays(now, -30).toISOString().slice(0, 10),
    status: "active",
  });

  const company = await db.orm.public.Company.create({
    address: "Bocaue, Bulacan",
    contactEmail: "recruitment@matching.test",
    contactPhone: "12345",
    industry: "Technology",
    institutionId,
    registeredName: "Matching Test Company",
    slug: "matching-test-company",
    source: "employer_registered",
    status: "verified",
  });

  return { company, now, term };
};

const createPosting = async (
  db: Database,
  input: {
    companyId: bigint;
    createdById: bigint;
    deadline: string;
    eligibleAllPrograms?: boolean;
    location?: string;
    now: Date;
    programs: readonly bigint[];
    requiredSkills: readonly (readonly [bigint, string])[];
    preferredSkills?: readonly (readonly [bigint, string])[];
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
    description: "Work with the team on daily tasks.",
    eligibleAllPrograms: input.eligibleAllPrograms ?? false,
    location: input.location ?? "Bocaue, Bulacan",
    positionTitle: input.title,
    publishedAt: input.now,
    recordVersion: 1,
    slug: input.slug,
    status: "published",
    workArrangement: "onsite",
  });

  await Promise.all([
    ...input.programs.map(
      async (programId) =>
        await db.orm.public.PostingProgram.create({
          postingId: posting.id,
          programId,
        })
    ),
    ...input.requiredSkills.map(
      async ([skillId]) =>
        await db.orm.public.PostingSkill.create({
          postingId: posting.id,
          skillId,
          skillType: "required",
        })
    ),
    ...(input.preferredSkills ?? []).map(
      async ([skillId]) =>
        await db.orm.public.PostingSkill.create({
          postingId: posting.id,
          skillId,
          skillType: "preferred",
        })
    ),
  ]);

  return posting;
};

const seedStudent = async (
  db: Database,
  input: {
    institutionId: bigint;
    preferredLocations: string;
    programId: bigint;
    skillIds: readonly bigint[];
    slug: string;
    studentId: string;
    termId: bigint;
  }
) => {
  const user = await db.orm.public.User.create({
    email: `${input.slug}@matching.test`,
    givenName: "Test",
    institutionId: input.institutionId,
    name: input.slug,
    role: "student",
    slug: input.slug,
    status: "active",
    surname: "Student",
  });

  await db.orm.public.StudentProfile.create({
    preferredLocations: input.preferredLocations,
    studentId: input.studentId,
    userId: user.id,
  });

  await db.orm.public.Enrollment.create({
    programId: input.programId,
    slug: `enrollment-${input.slug}`,
    studentId: user.id,
    termId: input.termId,
    yearLevel: 4,
  });

  await Promise.all(
    input.skillIds.map(
      async (skillId) =>
        await db.orm.public.StudentSkill.create({
          skillId,
          studentId: user.id,
        })
    )
  );

  return user;
};

const archivedSummaryOf = (matching: {
  matchedSkills: readonly string[];
  otherSkills: readonly string[];
  reasons: readonly unknown[];
  score: number;
}) => ({
  matchedSkills: matching.matchedSkills,
  otherSkills: matching.otherSkills,
  reasons: matching.reasons,
  score: matching.score,
});

describe("job matching integration", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("matches realistic profiles across all 13 programs", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const institution = BigInt(institutionId);

      const admin = await db.orm.public.User.where({
        slug: "test-admin",
      }).first();

      if (admin === null) {
        throw new Error("Missing test admin");
      }

      const { company, now, term } = await seedTermAndCompany(db, institution);
      const communication = await ensureSkill(db, "communication");
      const teamwork = await ensureSkill(db, "teamwork");
      const deadline = addDays(now, 30).toISOString().slice(0, 10);

      const specificSlugs = [
        ...new Set(
          programSlugs.flatMap((programSlug) => {
            const [slug] = programJobSkillMatches[programSlug];

            return slug === undefined ? [] : [slug];
          })
        ),
      ];

      const specificSkills = await Promise.all(
        specificSlugs.map(async (slug) => await ensureSkill(db, slug))
      );

      const specificSkillBySlug = new Map<
        string,
        (typeof specificSkills)[number]
      >(specificSkills.map((skill) => [skill.slug, skill]));

      await Promise.all(
        programSlugs.map(async (programSlug, index) => {
          const program = await db.orm.public.Program.create({
            abbreviation: abbreviationOf(programSlug),
            institutionId: institution,
            name: `${abbreviationOf(programSlug)} Program`,
            ojtStartYear: 4,
            requiredHoursDefault: 300,
            slug: programSlug,
            status: "active",
            totalYearLevels: 4,
          });

          const [specificSlug = ""] = programJobSkillMatches[programSlug];
          const specific = specificSkillBySlug.get(specificSlug);

          if (specific === undefined) {
            throw new Error("Missing specific skill");
          }

          await createPosting(db, {
            companyId: company.id,
            createdById: admin.id,
            deadline,
            now,
            preferredSkills: [[teamwork.id, "preferred"]],
            programs: [program.id],
            requiredSkills: [
              [specific.id, "required"],
              [communication.id, "required"],
            ],
            slug: `matching-${programSlug}`,
            title: `${abbreviationOf(programSlug)} Intern`,
          });

          const user = await seedStudent(db, {
            institutionId: institution,
            preferredLocations: "Bocaue, Bulacan",
            programId: program.id,
            skillIds: [communication.id, specific.id],
            slug: `matching-student-${index}`,
            studentId: `2026${String(index).padStart(4, "0")}`,
            termId: term.id,
          });

          const result = await run(
            discoverPostings({
              actor: studentActor(user, institution),
              query: discoveryQuery("all"),
            })
          );

          const item = result.items.find(
            (posting) => posting.slug === `matching-${programSlug}`
          );

          if (item === undefined) {
            throw new Error("Missing discovered posting");
          }

          const matched = item.matching.reasons.find(
            (reason) => reason.code === "matched_skills"
          );

          const expectedMatched = [
            titleOf(communication.slug),
            titleOf(specific.slug),
          ].toSorted((left, right) => left.localeCompare(right));

          expect({
            matched:
              matched?.code === "matched_skills"
                ? matched.skills.toSorted((left, right) =>
                    left.localeCompare(right)
                  )
                : [],
            missingPreferred: item.matching.missingSkills.preferred.map(
              (skill) => skill.slug
            ),
            missingRequired: item.matching.missingSkills.required.map(
              (skill) => skill.slug
            ),
            reasons: item.matching.reasons,
          }).toStrictEqual({
            matched: expectedMatched,
            missingPreferred: ["teamwork"],
            missingRequired: [],
            reasons: [
              {
                code: "program_match",
                program: abbreviationOf(programSlug),
              },
              {
                code: "matched_skills",
                skills: expectedMatched,
              },
              {
                code: "program_job_skills",
                program: abbreviationOf(programSlug),
                skills: ["Teamwork"],
              },
              {
                code: "preferred_location",
                location: "Bocaue, Bulacan",
              },
            ],
          });
        })
      );
    });
  });

  it("reads validated matching weights and ignores archived posting skills", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const institution = BigInt(institutionId);

      const admin = await db.orm.public.User.where({
        slug: "test-admin",
      }).first();

      if (admin === null) {
        throw new Error("Missing test admin");
      }

      const { company, now, term } = await seedTermAndCompany(db, institution);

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

      const communication = await ensureSkill(db, "communication");

      const archivedTeamwork = await ensureSkill(db, "teamwork", {
        archivedAt: now,
      });

      const deadline = addDays(now, 30).toISOString().slice(0, 10);

      const allProgramPosting = await createPosting(db, {
        companyId: company.id,
        createdById: admin.id,
        deadline,
        eligibleAllPrograms: true,
        now,
        programs: [],
        requiredSkills: [],
        slug: "all-programs-posting",
        title: "All Programs Intern",
      });

      const archivedSkillPosting = await createPosting(db, {
        companyId: company.id,
        createdById: admin.id,
        deadline,
        now,
        programs: [program.id],
        requiredSkills: [[archivedTeamwork.id, "required"]],
        slug: "archived-skill-posting",
        title: "Archived Skill Intern",
      });

      const user = await seedStudent(db, {
        institutionId: institution,
        preferredLocations: "",
        programId: program.id,
        skillIds: [communication.id],
        slug: "matching-settings-student",
        studentId: "20269999",
        termId: term.id,
      });

      const actor = studentActor(user, institution);

      const runDiscovery = async () => {
        const result = await run(
          discoverPostings({
            actor,
            query: discoveryQuery("all"),
          })
        );

        const allProgramItem = result.items.find(
          (item) => item.slug === allProgramPosting.slug
        );

        const archivedItem = result.items.find(
          (item) => item.slug === archivedSkillPosting.slug
        );

        if (allProgramItem === undefined || archivedItem === undefined) {
          throw new Error("Missing discovered posting");
        }

        return { allProgramItem, archivedItem };
      };

      const defaults = await runDiscovery();

      expect({
        allProgramScore: defaults.allProgramItem.matching.score,
        archived: archivedSummaryOf(defaults.archivedItem.matching),
      }).toStrictEqual({
        allProgramScore: 0.4,
        archived: {
          matchedSkills: [],
          otherSkills: [],
          reasons: [{ code: "program_match", program: "BSIS" }],
          score: 0.4,
        },
      });

      await Promise.all(
        (
          [
            [discoveryMatchWeightSettingKeys.program, 0.8],
            [discoveryMatchWeightSettingKeys.skills, 0.1],
            [discoveryMatchWeightSettingKeys.location, 0.1],
          ] as const
        ).map(
          async ([settingKey, settingValue]) =>
            await db.orm.public.SystemSetting.upsert({
              create: { settingKey, settingValue },
              update: { settingValue },
              conflictOn: ["settingKey"],
            })
        )
      );

      const configured = await runDiscovery();

      await db.orm.public.SystemSetting.where({
        settingKey: discoveryMatchWeightSettingKeys.program,
      }).updateFirst({ settingValue: "invalid" });

      const invalid = await runDiscovery();

      expect([
        defaults.allProgramItem.matching.score,
        configured.allProgramItem.matching.score,
        invalid.allProgramItem.matching.score,
      ]).toStrictEqual([0.4, 0.8, 0.4]);
    });
  });
});
