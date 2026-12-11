import type { Database } from "@db/index";

// Academics track of the seed: the single institution, the 13 programs from
// the Functional Requirements, one demo academic term, and one demo section
// per program (at its OJT start year). All writes are idempotent upserts by
// slug, reusing the slugs the inline seed in prisma/seed.ts already used
// ("main", program slugs, "seed-term") so wiring this module in renames the
// existing institution row instead of creating a duplicate.

const INSTITUTION = {
  slug: "main",
  name: "La Concepcion College",
} as const;

const SEED_TERM_START = new Date("2026-06-01T00:00:00.000Z");
const SEED_TERM_END = new Date("2026-11-30T00:00:00.000Z");

interface ProgramSeed {
  slug: string;
  abbreviation: string;
  name: string;
  major: string | null;
  totalYearLevels: number;
  ojtStartYear: number;
  requiredHoursDefault: number;
}

// Required hours default to 300 for every program (Functional Requirements
// v6: "required hours (default: 300, configurable)"); BSCE is the only
// program whose OJT starts in year 3, all others start in year 4.
const PROGRAMS: readonly ProgramSeed[] = [
  {
    slug: "bsa",
    abbreviation: "BSA",
    name: "Bachelor of Science in Accountancy",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bsais",
    abbreviation: "BSAIS",
    name: "Bachelor of Science in Accounting Information System",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bsat",
    abbreviation: "BSAT",
    name: "Bachelor of Science in Accounting Technology",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bsba",
    abbreviation: "BSBA",
    name: "Bachelor of Science in Business Administration",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bsce",
    abbreviation: "BSCE",
    name: "Bachelor of Science in Civil Engineering",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 3,
    requiredHoursDefault: 300,
  },
  {
    slug: "bscrim",
    abbreviation: "BSCRIM",
    name: "Bachelor of Science in Criminology",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bael",
    abbreviation: "BAEL",
    name: "Bachelor of Arts in English Language",
    major: "Mass Communication",
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bshm",
    abbreviation: "BSHM",
    name: "Bachelor of Science in Hospitality Management",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bsis",
    abbreviation: "BSIS",
    name: "Bachelor of Science in Information Systems",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bspsych",
    abbreviation: "BSPSYCH",
    name: "Bachelor of Science in Psychology",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "beed",
    abbreviation: "BEEd",
    name: "Bachelor of Elementary Education",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bsed",
    abbreviation: "BSEd",
    name: "Bachelor of Secondary Education",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bped",
    abbreviation: "BPEd",
    name: "Bachelor of Physical Education",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
];

export const seedAcademics = async (prisma: Database) => {
  const institution = await prisma.institution.upsert({
    where: { slug: INSTITUTION.slug },
    create: { slug: INSTITUTION.slug, name: INSTITUTION.name },
    update: { archivedAt: null, name: INSTITUTION.name },
  });

  const programs = await Promise.all(
    PROGRAMS.map(async (program) => {
      const data = {
        abbreviation: program.abbreviation,
        archivedAt: null,
        institutionId: institution.id,
        major: program.major,
        name: program.name,
        ojtStartYear: program.ojtStartYear,
        requiredHoursDefault: program.requiredHoursDefault,
        status: "active" as const,
        totalYearLevels: program.totalYearLevels,
      };

      return await prisma.program.upsert({
        where: { slug: program.slug },
        create: { slug: program.slug, ...data },
        update: data,
      });
    })
  );

  const term = await prisma.academicTerm.upsert({
    where: { slug: "seed-term" },
    create: {
      academicYear: "2026-2027",
      archivedAt: null,
      endDate: SEED_TERM_END,
      institutionId: institution.id,
      semester: "first",
      slug: "seed-term",
      startDate: SEED_TERM_START,
      status: "active",
    },
    update: {
      academicYear: "2026-2027",
      archivedAt: null,
      endDate: SEED_TERM_END,
      institutionId: institution.id,
      semester: "first",
      startDate: SEED_TERM_START,
      status: "active",
    },
  });

  // One minimal demo section per program, at the program's OJT start year.
  const sections = await Promise.all(
    programs.map(async (program) => {
      const yearLevel = program.ojtStartYear;
      const sectionIdentifier = "A";
      const data = {
        archivedAt: null,
        generatedName: `${program.abbreviation}${yearLevel}${sectionIdentifier}`,
        programId: program.id,
        sectionIdentifier,
        status: "active" as const,
        termId: term.id,
        yearLevel,
      };
      const slug = `seed-section-${program.slug}`;

      return await prisma.section.upsert({
        where: { slug },
        create: { slug, ...data },
        update: data,
      });
    })
  );

  return { institution, programs, term, sections };
};
