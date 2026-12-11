import { randomBytes, scrypt } from "node:crypto";
import type { ScryptOptions } from "node:crypto";
import { promisify } from "node:util";

import { deriveDisplayName } from "@db/index";
import type { Database } from "@db/index";

// Scenario track of the seed: one small, deterministic demo scenario on the
// finalized schema — a verified company (with a representative and accepted
// documents) owned by an employer user, two students with profiles and
// skills, one adviser assigned to their section, a published posting, and
// enrollments in the demo term.
//
// Reference rows are reused, not duplicated: institution ("main"), program
// ("bsis"), term ("seed-term"), and the BSIS section created by
// seed-academics.ts ("seed-section-bsis") are upserted by the same slugs and
// values that module uses, so this module also works when wired in on its
// own. Scenario-owned rows use distinct "scenario-*" slugs so wiring this
// module alongside the inline demo in prisma/seed.ts creates no duplicates.
//
// Password hashing is copied verbatim from hashPassword in prisma/seed.ts
// (same password, salt length, and scrypt parameters). It cannot be imported:
// seed.ts is an executable script, not a module.

const scryptAsync = promisify<string, string, number, ScryptOptions, Buffer>(
  scrypt
);

const hashPassword = async (password: string) => {
  const salt = randomBytes(16).toString("hex");

  const derived = await scryptAsync(password.normalize("NFKC"), salt, 64, {
    N: 16_384,
    maxmem: 128 * 16_384 * 16 * 2,
    p: 1,
    r: 16,
  });

  return `${salt}:${derived.toString("hex")}`;
};

const SEED_PASSWORD = "SeedPass1234!";
const SEED_TERM_START = new Date("2026-06-01T00:00:00.000Z");
const SEED_TERM_END = new Date("2026-11-30T00:00:00.000Z");
const SEED_DEADLINE = new Date("2027-01-31T00:00:00.000Z");

// Names/slugs match SEED_SKILLS in prisma/seed.ts.
const SCENARIO_SKILLS: readonly (readonly [string, string])[] = [
  ["database-basics", "Database basics"],
  ["spreadsheet-tools", "Spreadsheet tools"],
  ["documentation", "Documentation"],
  ["reporting", "Reporting"],
  ["presentation", "Presentation"],
];

export const seedScenario = async (prisma: Database) => {
  const institution = await prisma.institution.upsert({
    where: { slug: "main" },
    create: { archivedAt: null, name: "La Concepcion College", slug: "main" },
    update: { archivedAt: null, name: "La Concepcion College" },
  });

  const program = await prisma.program.upsert({
    where: { slug: "bsis" },
    create: {
      abbreviation: "BSIS",
      archivedAt: null,
      institutionId: institution.id,
      major: null,
      name: "Bachelor of Science in Information Systems",
      ojtStartYear: 4,
      requiredHoursDefault: 300,
      slug: "bsis",
      status: "active",
      totalYearLevels: 4,
    },
    update: {
      abbreviation: "BSIS",
      archivedAt: null,
      institutionId: institution.id,
      major: null,
      name: "Bachelor of Science in Information Systems",
      ojtStartYear: 4,
      requiredHoursDefault: 300,
      status: "active",
      totalYearLevels: 4,
    },
  });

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

  const section = await prisma.section.upsert({
    where: { slug: "seed-section-bsis" },
    create: {
      archivedAt: null,
      generatedName: "BSIS4A",
      programId: program.id,
      sectionIdentifier: "A",
      slug: "seed-section-bsis",
      status: "active",
      termId: term.id,
      yearLevel: 4,
    },
    update: {
      archivedAt: null,
      generatedName: "BSIS4A",
      programId: program.id,
      sectionIdentifier: "A",
      status: "active",
      termId: term.id,
      yearLevel: 4,
    },
  });

  const skills = await Promise.all(
    SCENARIO_SKILLS.map(
      async ([slug, name]) =>
        await prisma.skill.upsert({
          where: { slug },
          create: { archivedAt: null, name, slug },
          update: { archivedAt: null, name },
        })
    )
  );
  const skillBySlug = new Map(skills.map((skill) => [skill.slug, skill]));

  const password = await hashPassword(SEED_PASSWORD);
  const credentialFor = async (userId: bigint) =>
    await prisma.account.upsert({
      where: {
        providerId_accountId: {
          accountId: String(userId),
          providerId: "credential",
        },
      },
      create: {
        accountId: String(userId),
        password,
        providerId: "credential",
        userId,
      },
      update: { password },
    });

  const createUser = async (data: {
    email: string;
    givenName: string;
    institutionId?: bigint;
    role: "adviser" | "employer" | "student";
    slug: string;
    surname: string;
  }) => {
    const name = deriveDisplayName({
      givenName: data.givenName,
      surname: data.surname,
    });
    const fields = {
      email: data.email,
      emailVerified: true,
      givenName: data.givenName,
      ...(data.institutionId !== undefined && {
        institutionId: data.institutionId,
      }),
      name,
      role: data.role,
      status: "active" as const,
      surname: data.surname,
    };

    return await prisma.user.upsert({
      where: { slug: data.slug },
      create: { slug: data.slug, ...fields },
      update: fields,
    });
  };

  const adviser = await createUser({
    email: "adviser.scenario@catalyst.seed",
    givenName: "Ana",
    institutionId: institution.id,
    role: "adviser",
    slug: "scenario-adviser",
    surname: "Adviser",
  });
  const employer = await createUser({
    email: "employer.scenario@catalyst.seed",
    givenName: "Marco",
    role: "employer",
    slug: "scenario-employer",
    surname: "Reyes",
  });
  const student = await createUser({
    email: "student.scenario@catalyst.seed",
    givenName: "Maria",
    institutionId: institution.id,
    role: "student",
    slug: "scenario-student",
    surname: "Santos",
  });
  const student2 = await createUser({
    email: "student2.scenario@catalyst.seed",
    givenName: "Juan",
    institutionId: institution.id,
    role: "student",
    slug: "scenario-student-2",
    surname: "Dela Cruz",
  });

  await Promise.all(
    [adviser, employer, student, student2].map((user) =>
      credentialFor(user.id)
    )
  );

  await prisma.staffProfile.upsert({
    where: { userId: adviser.id },
    create: {
      employeeId: "EMP-SCENARIO-001",
      slug: "scenario-adviser-staff",
      userId: adviser.id,
    },
    update: { employeeId: "EMP-SCENARIO-001" },
  });

  const createFile = async (data: {
    originalFilename: string;
    slug: string;
    storageKey: string;
    uploadedById: bigint;
  }) =>
    await prisma.file.upsert({
      where: { slug: data.slug },
      create: {
        mimeType: "application/pdf",
        originalFilename: data.originalFilename,
        sizeBytes: 1024,
        slug: data.slug,
        storageKey: data.storageKey,
        uploadedById: data.uploadedById,
      },
      update: {
        originalFilename: data.originalFilename,
        uploadedById: data.uploadedById,
      },
    });

  const permitFile = await createFile({
    originalFilename: "scenario-business-permit.pdf",
    slug: "scenario-company-business-permit",
    storageKey: "seed/scenario/company-business-permit.pdf",
    uploadedById: employer.id,
  });
  const registrationFile = await createFile({
    originalFilename: "scenario-registration.pdf",
    slug: "scenario-company-registration",
    storageKey: "seed/scenario/company-registration.pdf",
    uploadedById: employer.id,
  });
  const resumeFile = await createFile({
    originalFilename: "scenario-resume.pdf",
    slug: "scenario-resume",
    storageKey: "seed/scenario/resume.pdf",
    uploadedById: student.id,
  });
  const resumeFile2 = await createFile({
    originalFilename: "scenario-resume-2.pdf",
    slug: "scenario-resume-2",
    storageKey: "seed/scenario/resume-2.pdf",
    uploadedById: student2.id,
  });

  const company = await prisma.company.upsert({
    where: { slug: "scenario-company" },
    create: {
      address: "Scenario Address 1, Bocaue, Bulacan",
      archivedAt: null,
      contactEmail: "contact@scenario-company.example",
      contactPhone: "09000000001",
      description: "Seed company for the demo scenario.",
      employerUserId: employer.id,
      industry: "Information Technology",
      institutionId: institution.id,
      registrationNumber: "SEC-SCENARIO-001",
      registeredName: "Scenario Company LLC",
      slug: "scenario-company",
      source: "employer_registered",
      status: "verified",
      submittedById: employer.id,
      verifiedAt: SEED_TERM_START,
      verifiedById: adviser.id,
    },
    update: {
      address: "Scenario Address 1, Bocaue, Bulacan",
      archivedAt: null,
      contactEmail: "contact@scenario-company.example",
      contactPhone: "09000000001",
      description: "Seed company for the demo scenario.",
      employerUserId: employer.id,
      industry: "Information Technology",
      institutionId: institution.id,
      registrationNumber: "SEC-SCENARIO-001",
      registeredName: "Scenario Company LLC",
      source: "employer_registered",
      status: "verified",
      submittedById: employer.id,
      verifiedAt: SEED_TERM_START,
      verifiedById: adviser.id,
    },
  });

  await prisma.companyRepresentative.upsert({
    where: { slug: "scenario-company-representative-employer" },
    create: {
      companyId: company.id,
      email: employer.email,
      fullName: "Marco Reyes",
      isAuthorizedRepresentative: true,
      jobTitle: "Operations Manager",
      slug: "scenario-company-representative-employer",
      status: "active",
      userId: employer.id,
      validFrom: SEED_TERM_START,
    },
    update: {
      email: employer.email,
      fullName: "Marco Reyes",
      isAuthorizedRepresentative: true,
      jobTitle: "Operations Manager",
      status: "active",
      userId: employer.id,
    },
  });
  await prisma.companyRepresentative.upsert({
    where: { slug: "scenario-company-representative-hr" },
    create: {
      companyId: company.id,
      email: "hr@scenario-company.example",
      fullName: "Liza Morales",
      isAuthorizedRepresentative: false,
      jobTitle: "HR Officer",
      slug: "scenario-company-representative-hr",
      status: "active",
      validFrom: SEED_TERM_START,
    },
    update: {
      email: "hr@scenario-company.example",
      fullName: "Liza Morales",
      isAuthorizedRepresentative: false,
      jobTitle: "HR Officer",
      status: "active",
    },
  });

  const createCompanyDocument = async (data: {
    documentType: "business_permit" | "registration";
    fileId: bigint;
    slug: string;
  }) =>
    await prisma.companyDocument.upsert({
      where: { slug: data.slug },
      create: {
        companyId: company.id,
        documentType: data.documentType,
        fileId: data.fileId,
        slug: data.slug,
        status: "accepted",
        versionNo: 1,
      },
      update: {
        documentType: data.documentType,
        fileId: data.fileId,
        status: "accepted",
        versionNo: 1,
      },
    });
  await createCompanyDocument({
    documentType: "business_permit",
    fileId: permitFile.id,
    slug: "scenario-company-doc-business-permit",
  });
  await createCompanyDocument({
    documentType: "registration",
    fileId: registrationFile.id,
    slug: "scenario-company-doc-registration",
  });

  await prisma.companyVerificationReview.upsert({
    where: { slug: "scenario-company-verification-review" },
    create: {
      companyId: company.id,
      decision: "approved",
      newStatus: "verified",
      previousStatus: "pending_verification",
      reason: "Seed verification review.",
      reviewerId: adviser.id,
      slug: "scenario-company-verification-review",
    },
    update: {
      decision: "approved",
      newStatus: "verified",
      previousStatus: "pending_verification",
      reason: "Seed verification review.",
      reviewerId: adviser.id,
    },
  });

  await prisma.studentProfile.upsert({
    where: { userId: student.id },
    create: {
      bio: "Seed student profile for the demo scenario.",
      preferredLocations: "Bocaue, Bulacan",
      resumeFileId: resumeFile.id,
      studentId: "20260011",
      userId: student.id,
    },
    update: {
      bio: "Seed student profile for the demo scenario.",
      preferredLocations: "Bocaue, Bulacan",
      resumeFileId: resumeFile.id,
    },
  });
  await prisma.studentProfile.upsert({
    where: { userId: student2.id },
    create: {
      bio: "Second seed student profile for the demo scenario.",
      preferredLocations: "Bocaue, Bulacan",
      resumeFileId: resumeFile2.id,
      studentId: "20260012",
      userId: student2.id,
    },
    update: {
      bio: "Second seed student profile for the demo scenario.",
      preferredLocations: "Bocaue, Bulacan",
      resumeFileId: resumeFile2.id,
    },
  });

  const linkStudentSkills = async (studentId: bigint, slugs: string[]) =>
    await Promise.all(
      slugs.map(async (slug) => {
        const skill = skillBySlug.get(slug);
        if (skill === undefined) {
          throw new Error(`Scenario skill missing: ${slug}`);
        }
        return await prisma.studentSkill.upsert({
          where: { studentId_skillId: { skillId: skill.id, studentId } },
          create: { skillId: skill.id, studentId },
          update: {},
        });
      })
    );
  await linkStudentSkills(student.id, [
    "database-basics",
    "spreadsheet-tools",
    "documentation",
  ]);
  await linkStudentSkills(student2.id, ["reporting", "presentation"]);

  const enrollStudent = async (studentUserId: bigint, slug: string) =>
    await prisma.enrollment.upsert({
      where: {
        studentId_termId: { studentId: studentUserId, termId: term.id },
      },
      create: {
        programId: program.id,
        sectionId: section.id,
        slug,
        status: "enrolled",
        studentId: studentUserId,
        termId: term.id,
        yearLevel: 4,
      },
      update: {
        programId: program.id,
        sectionId: section.id,
        status: "enrolled",
        yearLevel: 4,
      },
    });
  const enrollment = await enrollStudent(student.id, "scenario-enrollment");
  await enrollStudent(student2.id, "scenario-enrollment-2");

  await prisma.adviserAssignment.upsert({
    where: { slug: "scenario-adviser-assignment" },
    create: {
      adviserId: adviser.id,
      assignedById: adviser.id,
      programId: program.id,
      sectionId: section.id,
      slug: "scenario-adviser-assignment",
      status: "active",
      termId: term.id,
      yearLevel: 4,
    },
    update: { status: "active" },
  });

  const posting = await prisma.posting.upsert({
    where: { slug: "scenario-posting" },
    create: {
      archivedAt: null,
      availableSlots: 5,
      companyId: company.id,
      createdById: employer.id,
      deadline: SEED_DEADLINE,
      description: "Seed OJT internship posting for the demo scenario.",
      eligibleAllPrograms: false,
      expectedStartDate: SEED_TERM_START,
      location: "Bocaue, Bulacan",
      positionTitle: "Scenario OJT Intern",
      publishedAt: SEED_TERM_START,
      reviewerId: adviser.id,
      slug: "scenario-posting",
      status: "published",
      workArrangement: "onsite",
    },
    update: {
      archivedAt: null,
      availableSlots: 5,
      deadline: SEED_DEADLINE,
      description: "Seed OJT internship posting for the demo scenario.",
      eligibleAllPrograms: false,
      expectedStartDate: SEED_TERM_START,
      location: "Bocaue, Bulacan",
      positionTitle: "Scenario OJT Intern",
      publishedAt: SEED_TERM_START,
      reviewerId: adviser.id,
      status: "published",
      workArrangement: "onsite",
    },
  });

  await prisma.postingProgram.upsert({
    where: {
      postingId_programId: { postingId: posting.id, programId: program.id },
    },
    create: { postingId: posting.id, programId: program.id },
    update: {},
  });
  await Promise.all(
    (
      [
        ["database-basics", "required"],
        ["documentation", "preferred"],
      ] as const
    ).map(async ([slug, skillType]) => {
      const skill = skillBySlug.get(slug);
      if (skill === undefined) {
        throw new Error(`Scenario skill missing: ${slug}`);
      }
      return await prisma.postingSkill.upsert({
        where: {
          postingId_skillId: { postingId: posting.id, skillId: skill.id },
        },
        create: { postingId: posting.id, skillId: skill.id, skillType },
        update: { skillType },
      });
    })
  );

  return {
    adviser,
    company,
    employer,
    enrollment,
    posting,
    program,
    section,
    student,
    student2,
    term,
  };
};
