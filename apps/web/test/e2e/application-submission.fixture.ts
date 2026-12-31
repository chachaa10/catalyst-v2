import { randomUUID } from "node:crypto";

import { createPrismaClient } from "@catalyst-v2/db";

import type { AuthRoleUser } from "./auth-roles.fixture";
import { AUTH_ROLE_USERS, seedAuthRolesFixture } from "./auth-roles.fixture";
import { guardE2eDatabase } from "./env";

export const APPLICATION_E2E_MESSAGE = "Autosaved application draft message";
export const APPLICATION_E2E_RESUME = "e2e-resume.pdf";
export const APPLICATION_E2E_ENDORSEMENT = "e2e-endorsement.pdf";
export const APPLICATION_E2E_PORTFOLIO = "e2e-portfolio.pdf";

export const seedApplicationE2eFixture = async (databaseUrl: string) => {
  const url = guardE2eDatabase(databaseUrl);
  const runKey = randomUUID().slice(0, 8);
  const postingSlug = `e2e-application-posting-${runKey}`;

  const studentAccount: AuthRoleUser = {
    email: `mikaela.ramos.${runKey}@catalyst.seed`,
    givenName: "Mikaela",
    home: "/student",
    name: "Mikaela Ramos",
    password: "RoleStudent1234!",
    role: "student",
    slug: `e2e-application-student-${runKey}`,
    surname: "Ramos",
  };

  const seeded = await seedAuthRolesFixture(url, [
    ...AUTH_ROLE_USERS,
    studentAccount,
  ]);

  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const student = await db.orm.public.User.where({
      slug: studentAccount.slug,
    }).firstOrThrow();

    const program = await db.orm.public.Program.where({
      slug: "bsce",
    }).firstOrThrow();

    const term = await db.orm.public.AcademicTerm.where({
      slug: "e2e-term",
    }).firstOrThrow();

    const section = await db.orm.public.Section.where({
      slug: "e2e-section-bsce",
    }).firstOrThrow();

    const now = new Date();

    const studentId = `9${String(
      Number.parseInt(runKey.slice(0, 7), 16) % 10_000_000
    ).padStart(7, "0")}`;

    await db.orm.public.StudentProfile.upsert({
      create: { studentId, userId: student.id },
      update: { studentId },
      conflictOn: ["userId"],
    });

    await db.orm.public.Enrollment.create({
      programId: program.id,
      sectionId: section.id,
      slug: `e2e-application-enrollment-${runKey}`,
      status: "enrolled",
      studentId: student.id,
      termId: term.id,
      yearLevel: 3,
    });

    await db.orm.public.SystemSetting.where({
      settingKey: "applications.endorsement_required",
    }).deleteAll();

    const representative = await db.orm.public.User.upsert({
      create: {
        email: `application.representative.${runKey}@catalyst.seed`,
        emailVerified: true,
        givenName: "Rowan",
        institutionId: seeded.institution.id,
        name: "Rowan Recruiter",
        role: "company_representative",
        slug: `e2e-application-representative-${runKey}`,
        status: "active",
        surname: "Recruiter",
      },
      update: {
        email: `application.representative.${runKey}@catalyst.seed`,
        emailVerified: true,
        institutionId: seeded.institution.id,
        name: "Rowan Recruiter",
        role: "company_representative",
        status: "active",
      },
      conflictOn: ["slug"],
    });

    const company = await db.orm.public.Company.upsert({
      create: {
        address: "Manila",
        contactEmail: `hr.${runKey}@e2e-application.seed`,
        contactPhone: "02-8123-4567",
        employerUserId: representative.id,
        industry: "Technology",
        institutionId: seeded.institution.id,
        registeredName: "E2E Application Company",
        slug: `e2e-application-company-${runKey}`,
        source: "employer_registered",
        status: "verified",
      },
      update: {
        contactEmail: `hr.${runKey}@e2e-application.seed`,
        contactPhone: "02-8123-4567",
        employerUserId: representative.id,
        institutionId: seeded.institution.id,
        registeredName: "E2E Application Company",
        status: "verified",
      },
      conflictOn: ["slug"],
    });

    await db.orm.public.CompanyRepresentative.upsert({
      create: {
        companyId: company.id,
        email: representative.email,
        fullName: representative.name,
        isAuthorizedRepresentative: true,
        jobTitle: "Recruiter",
        slug: `e2e-application-representative-member-${runKey}`,
        status: "active",
        userId: representative.id,
      },
      update: {
        companyId: company.id,
        email: representative.email,
        fullName: representative.name,
        isAuthorizedRepresentative: true,
        status: "active",
        userId: representative.id,
      },
      conflictOn: ["slug"],
    });

    const manila = await db.orm.public.CompanyBranch.upsert({
      create: { address: "Manila", companyId: company.id },
      update: {},
      conflictOn: ["companyId", "address"],
    });

    const cebu = await db.orm.public.CompanyBranch.upsert({
      create: { address: "Cebu City", companyId: company.id },
      update: {},
      conflictOn: ["companyId", "address"],
    });

    const deadline = new Date(now.getTime() + 30 * 86_400_000)
      .toISOString()
      .slice(0, 10);

    const posting = await db.orm.public.Posting.select("id").create({
      allowanceCategory: "with_allowance",
      allowReapply: true,
      applicationRequirements: [
        {
          instructions: "Upload a short portfolio PDF.",
          key: "portfolio",
          label: "Portfolio",
        },
      ],
      availableSlots: 4,
      branchBased: true,
      branches: (r) =>
        r.create([
          { locationId: manila.id, target: 2 },
          { locationId: cebu.id, target: 2 },
        ]),
      companyId: company.id,
      createdById: representative.id,
      deadline,
      department: "Engineering",
      description: "Build and test software applications with the team.",
      eligibleAllPrograms: true,
      location: "Manila, Cebu City",
      positionTitle: "E2E Application Role",
      qualifications: "Junior or senior standing.",
      responsibilities: "Write code and review changes with a mentor.",
      slug: postingSlug,
      status: "draft",
      workArrangement: "onsite",
    });

    await db.orm.public.Posting.where({ id: posting.id }).updateFirst({
      applicationRequirements: [
        {
          instructions: "Upload a short portfolio PDF.",
          key: "portfolio",
          label: "Portfolio",
        },
      ],
      deadline,
      description: "Build and test software applications with the team.",
      publishedAt: now,
      status: "published",
    });

    const createDocument = async (
      slug: string,
      fileName: string,
      type: "endorsement_letter" | "other" | "resume"
    ) => {
      const file = await db.orm.public.File.upsert({
        create: {
          mimeType: "application/pdf",
          originalFilename: fileName,
          scanStatus: "clean",
          sizeBytes: 1024n,
          slug,
          storageKey: `files/2026/12/${slug}`,
          uploadedById: student.id,
        },
        update: {
          originalFilename: fileName,
          scanStatus: "clean",
          uploadedById: student.id,
        },
        conflictOn: ["slug"],
      });

      await db.orm.public.AuditLog.where({
        action: "document.upload",
        entitySlug: file.slug,
        entityType: "file",
      }).deleteAll();
      await db.orm.public.AuditLog.create({
        action: "document.upload",
        actorId: student.id,
        actorRole: "student",
        entityId: file.id,
        entitySlug: file.slug,
        entityType: "file",
        newValues: { type },
      });
    };

    const resumeFileSlug = `e2e-application-resume-${runKey}`;
    const endorsementFileSlug = `e2e-application-endorsement-${runKey}`;
    const portfolioFileSlug = `e2e-application-portfolio-${runKey}`;

    await createDocument(resumeFileSlug, APPLICATION_E2E_RESUME, "resume");
    await createDocument(
      endorsementFileSlug,
      APPLICATION_E2E_ENDORSEMENT,
      "endorsement_letter"
    );
    await createDocument(portfolioFileSlug, APPLICATION_E2E_PORTFOLIO, "other");

    return {
      company,
      endorsementFileSlug,
      portfolioFileSlug,
      postingId: posting.id,
      postingSlug,
      representative,
      resumeFileSlug,
      runKey,
      student,
      studentCredentials: studentAccount,
    };
  } finally {
    await db.close();
  }
};
