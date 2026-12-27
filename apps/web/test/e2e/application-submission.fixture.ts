import { createPrismaClient } from "@catalyst-v2/db";

import { AUTH_ROLE_USERS, seedAuthRolesFixture } from "./auth-roles.fixture";
import { guardE2eDatabase } from "./env";

export const APPLICATION_E2E_POSTING_SLUG = "e2e-application-posting";
export const APPLICATION_E2E_MESSAGE = "Autosaved application draft message";
export const APPLICATION_E2E_RESUME = "e2e-resume.pdf";
export const APPLICATION_E2E_ENDORSEMENT = "e2e-endorsement.pdf";
export const APPLICATION_E2E_PORTFOLIO = "e2e-portfolio.pdf";

const studentUser = AUTH_ROLE_USERS.find((user) => user.role === "student");

if (studentUser === undefined) {
  throw new Error("Missing student role fixture");
}

export const seedApplicationE2eFixture = async (databaseUrl: string) => {
  const url = guardE2eDatabase(databaseUrl);
  const seeded = await seedAuthRolesFixture(url);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const student = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-role-student" },
    });

    const program = await db.program.findUniqueOrThrow({
      where: { slug: "bsce" },
    });

    const term = await db.academicTerm.findUniqueOrThrow({
      where: { slug: "e2e-term" },
    });

    const section = await db.section.findUniqueOrThrow({
      where: { slug: "e2e-section-bsce" },
    });

    const now = new Date();

    await db.studentProfile.upsert({
      where: { userId: student.id },
      create: { studentId: "20261420", userId: student.id },
      update: { studentId: "20261420" },
    });

    await db.enrollment.deleteMany({
      where: { studentId: student.id, sectionId: section.id, termId: term.id },
    });
    await db.enrollment.create({
      data: {
        programId: program.id,
        sectionId: section.id,
        slug: "e2e-application-enrollment",
        status: "enrolled",
        studentId: student.id,
        termId: term.id,
        yearLevel: 3,
      },
    });

    await db.systemSetting.deleteMany({
      where: { settingKey: "applications.endorsement_required" },
    });

    const representative = await db.user.upsert({
      where: { slug: "e2e-application-representative" },
      create: {
        email: "application.representative@catalyst.seed",
        emailVerified: true,
        givenName: "Rowan",
        institutionId: seeded.institution.id,
        name: "Rowan Recruiter",
        role: "company_representative",
        slug: "e2e-application-representative",
        status: "active",
        surname: "Recruiter",
      },
      update: {
        email: "application.representative@catalyst.seed",
        emailVerified: true,
        institutionId: seeded.institution.id,
        name: "Rowan Recruiter",
        role: "company_representative",
        status: "active",
      },
    });

    const company = await db.company.upsert({
      where: { slug: "e2e-application-company" },
      create: {
        address: "Manila",
        contactEmail: "hr@e2e-application.seed",
        contactPhone: "02-8123-4567",
        employerUserId: representative.id,
        industry: "Technology",
        institutionId: seeded.institution.id,
        registeredName: "E2E Application Company",
        slug: "e2e-application-company",
        source: "employer_registered",
        status: "verified",
      },
      update: {
        contactEmail: "hr@e2e-application.seed",
        contactPhone: "02-8123-4567",
        employerUserId: representative.id,
        institutionId: seeded.institution.id,
        registeredName: "E2E Application Company",
        status: "verified",
      },
    });

    await db.companyRepresentative.upsert({
      where: { slug: "e2e-application-representative-member" },
      create: {
        companyId: company.id,
        email: representative.email,
        fullName: representative.name,
        isAuthorizedRepresentative: true,
        jobTitle: "Recruiter",
        slug: "e2e-application-representative-member",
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
    });

    const manila = await db.companyBranch.upsert({
      where: {
        companyId_address: { address: "Manila", companyId: company.id },
      },
      create: { address: "Manila", companyId: company.id },
      update: {},
    });

    const cebu = await db.companyBranch.upsert({
      where: {
        companyId_address: { address: "Cebu City", companyId: company.id },
      },
      create: { address: "Cebu City", companyId: company.id },
      update: {},
    });

    await db.applicationDraft.deleteMany({
      where: { posting: { slug: APPLICATION_E2E_POSTING_SLUG } },
    });

    const fixtureApplications = await db.application.findMany({
      select: { id: true },
      where: { posting: { slug: APPLICATION_E2E_POSTING_SLUG } },
    });

    const fixtureApplicationIds = fixtureApplications.map((row) => row.id);

    await db.interviewRescheduleRequest.deleteMany({
      where: { applicationId: { in: fixtureApplicationIds } },
    });
    await db.interviewRound.deleteMany({
      where: { applicationId: { in: fixtureApplicationIds } },
    });
    await db.application.deleteMany({
      where: { posting: { slug: APPLICATION_E2E_POSTING_SLUG } },
    });

    const deadline = new Date(now.getTime() + 30 * 86_400_000);

    const existing = await db.posting.findUnique({
      select: { id: true },
      where: { slug: APPLICATION_E2E_POSTING_SLUG },
    });

    const posting =
      existing === null
        ? await db.posting.create({
            data: {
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
              branches: {
                create: [
                  { locationId: manila.id, target: 2 },
                  { locationId: cebu.id, target: 2 },
                ],
              },
              companyId: company.id,
              createdById: representative.id,
              deadline,
              department: "Engineering",
              description:
                "Build and test software applications with the team.",
              eligibleAllPrograms: true,
              location: "Manila, Cebu City",
              positionTitle: "E2E Application Role",
              qualifications: "Junior or senior standing.",
              responsibilities: "Write code and review changes with a mentor.",
              slug: APPLICATION_E2E_POSTING_SLUG,
              status: "draft",
              workArrangement: "onsite",
            },
            select: { id: true },
          })
        : { id: existing.id };

    await db.posting.update({
      data: {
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
      },
      where: { id: posting.id },
    });

    const createDocument = async (
      slug: string,
      fileName: string,
      type: "endorsement_letter" | "other" | "resume"
    ) => {
      const file = await db.file.upsert({
        where: { slug },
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
      });

      await db.auditLog.deleteMany({
        where: {
          action: "document.upload",
          entitySlug: file.slug,
          entityType: "file",
        },
      });
      await db.auditLog.create({
        data: {
          action: "document.upload",
          actorId: student.id,
          actorRole: "student",
          entityId: file.id,
          entitySlug: file.slug,
          entityType: "file",
          newValues: { type },
        },
      });
    };

    await createDocument(
      "e2e-application-resume",
      APPLICATION_E2E_RESUME,
      "resume"
    );
    await createDocument(
      "e2e-application-endorsement",
      APPLICATION_E2E_ENDORSEMENT,
      "endorsement_letter"
    );
    await createDocument(
      "e2e-application-portfolio",
      APPLICATION_E2E_PORTFOLIO,
      "other"
    );

    return {
      company,
      postingId: posting.id,
      student,
    };
  } finally {
    await db.$disconnect();
  }
};
