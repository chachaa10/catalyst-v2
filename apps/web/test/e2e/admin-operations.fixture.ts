import { createPrismaClient, deriveDisplayName } from "@catalyst-v2/db";

import { guardE2eDatabase } from "./env";

export const OPS_COMPANY_NAME = "Ops Verified Company";
export const OPS_COMPANY_SLUG = "ops-company";
export const OPS_ADVISER_NAME = "Ops Second";
export const OPS_STUDENT_CODE = "OPS001";
export const OPS_PAGER_PAGE_SIZE = 20;
export const OPS_PAGER_COUNT = OPS_PAGER_PAGE_SIZE + 1;

const opsAdviserAssignmentSlug = "ops-adviser-assignment";
const opsStart = new Date("2026-06-01T00:00:00.000Z");

export const seedAdminOperationsFixture = async (databaseUrl: string) => {
  const url = guardE2eDatabase(databaseUrl);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const institution = await db.institution.findUniqueOrThrow({
      where: { slug: "main" },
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

    const admin = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-admin" },
    });

    const adviser = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-adviser" },
    });

    const opsUser = async (parts: {
      email: string;
      givenName: string;
      role: "adviser" | "company_representative" | "student";
      slug: string;
      surname: string;
    }) => {
      const name = deriveDisplayName({
        givenName: parts.givenName,
        surname: parts.surname,
      });

      const fields = {
        archivedAt: null,
        banned: false,
        email: parts.email,
        emailVerified: true,
        givenName: parts.givenName,
        institutionId: institution.id,
        mustChangePassword: false,
        name,
        role: parts.role,
        status: "active" as const,
        surname: parts.surname,
      };

      return await db.user.upsert({
        where: { slug: parts.slug },
        create: { slug: parts.slug, ...fields },
        update: fields,
      });
    };

    const employer = await opsUser({
      email: "ops.employer@catalyst.seed",
      givenName: "Ops",
      role: "company_representative",
      slug: "ops-employer",
      surname: "Company Representative",
    });

    const secondAdviser = await opsUser({
      email: "ops.adviser@catalyst.seed",
      givenName: "Ops",
      role: "adviser",
      slug: "ops-adviser",
      surname: "Second",
    });

    const student = await opsUser({
      email: "ops.student@catalyst.seed",
      givenName: "Ops",
      role: "student",
      slug: "ops-student",
      surname: "Placement",
    });

    await db.staffProfile.upsert({
      where: { userId: secondAdviser.id },
      create: {
        employeeId: "OPS-EMP-002",
        slug: "ops-adviser-staff",
        userId: secondAdviser.id,
      },
      update: { employeeId: "OPS-EMP-002" },
    });

    await db.studentProfile.upsert({
      where: { userId: student.id },
      create: {
        bio: "Ops e2e seeded student profile.",
        studentId: OPS_STUDENT_CODE,
        userId: student.id,
      },
      update: {
        bio: "Ops e2e seeded student profile.",
        studentId: OPS_STUDENT_CODE,
      },
    });

    const proofFile = await db.file.upsert({
      where: { slug: "ops-proof-of-acceptance" },
      create: {
        mimeType: "application/pdf",
        originalFilename: "ops-proof-of-acceptance.pdf",
        sizeBytes: 1024,
        slug: "ops-proof-of-acceptance",
        storageKey: "seed/ops/proof-of-acceptance.pdf",
        uploadedById: admin.id,
      },
      update: { uploadedById: admin.id },
    });

    const companyFields = {
      address: "Ops Address 1, Bocaue, Bulacan",
      archivedAt: null,
      contactEmail: "ops.company@example.com",
      contactPhone: "09000000002",
      description: "Ops e2e seeded company.",
      employerUserId: employer.id,
      industry: "Civil Engineering",
      institutionId: institution.id,
      registrationNumber: "OPS-SEC-001",
      registeredName: OPS_COMPANY_NAME,
      source: "employer_registered" as const,
      status: "verified" as const,
      submittedById: employer.id,
      verifiedAt: opsStart,
      verifiedById: admin.id,
      website: null,
    };

    const company = await db.company.upsert({
      where: { slug: OPS_COMPANY_SLUG },
      create: { slug: OPS_COMPANY_SLUG, ...companyFields },
      update: companyFields,
    });

    await db.companyRepresentative.upsert({
      where: { slug: "ops-company-representative" },
      create: {
        companyId: company.id,
        email: employer.email,
        fullName: "Ops Representative",
        isAuthorizedRepresentative: true,
        jobTitle: "Operations Manager",
        slug: "ops-company-representative",
        status: "active",
        userId: employer.id,
        validFrom: opsStart,
      },
      update: {
        email: employer.email,
        fullName: "Ops Representative",
        isAuthorizedRepresentative: true,
        jobTitle: "Operations Manager",
        status: "active",
        userId: employer.id,
      },
    });

    await db.auditLog.deleteMany({
      where: {
        action: "company.verified",
        entitySlug: OPS_COMPANY_SLUG,
        entityType: "company",
      },
    });
    await db.auditLog.create({
      data: {
        action: "company.verified",
        actorId: admin.id,
        actorRole: "admin",
        entityId: company.id,
        entitySlug: OPS_COMPANY_SLUG,
        entityType: "company",
        newValues: { outcome: "done" },
        reason: "Ops e2e seeded verification.",
      },
    });

    await db.adviserAssignment.upsert({
      where: { slug: opsAdviserAssignmentSlug },
      create: {
        adviserId: secondAdviser.id,
        assignedById: admin.id,
        createdAt: new Date(Date.now() + 120_000),
        programId: program.id,
        sectionId: section.id,
        slug: opsAdviserAssignmentSlug,
        status: "active",
        termId: term.id,
        yearLevel: 3,
      },
      update: {
        adviserId: secondAdviser.id,
        assignedById: admin.id,
        createdAt: new Date(Date.now() + 120_000),
        programId: program.id,
        sectionId: section.id,
        status: "active",
        termId: term.id,
        yearLevel: 3,
      },
    });

    const enrollment = await db.enrollment.upsert({
      where: {
        studentId_termId: { studentId: student.id, termId: term.id },
      },
      create: {
        programId: program.id,
        sectionId: section.id,
        slug: "ops-enrollment",
        status: "enrolled",
        studentId: student.id,
        termId: term.id,
        yearLevel: 3,
      },
      update: {
        programId: program.id,
        sectionId: section.id,
        status: "enrolled",
        yearLevel: 3,
      },
    });

    const externalRequest = await db.externalPlacementRequest.upsert({
      where: { slug: "ops-external-request" },
      create: {
        companyId: company.id,
        enrollmentId: enrollment.id,
        positionTitle: "Ops OJT Intern",
        proofOfAcceptanceFileId: proofFile.id,
        slug: "ops-external-request",
        status: "confirmed",
        studentId: student.id,
      },
      update: {
        companyId: company.id,
        enrollmentId: enrollment.id,
        positionTitle: "Ops OJT Intern",
        proofOfAcceptanceFileId: proofFile.id,
        status: "confirmed",
      },
    });

    const placementFields = {
      adviserId: adviser.id,
      applicationId: null,
      carryOverMinutes: 0,
      companyId: company.id,
      completedAt: null,
      confirmedAt: opsStart,
      endedAt: null,
      endReason: null,
      enrollmentId: enrollment.id,
      externalRequestId: externalRequest.id,
      officialCompletionDate: null,
      officialStartDate: opsStart,
      positionTitle: "Ops OJT Intern",
      postingId: null,
      programId: program.id,
      requiredHoursSnapshot: 300,
      sectionId: section.id,
      source: "external" as const,
      status: "active" as const,
      studentId: student.id,
      supervisorName: "Ops Supervisor",
      workArrangement: "onsite" as const,
      workLocation: "Bocaue, Bulacan",
    };

    const placement = await db.placement.upsert({
      where: { slug: "ops-placement" },
      create: { slug: "ops-placement", ...placementFields },
      update: placementFields,
    });

    await db.timeRecord.upsert({
      where: { slug: "ops-time-record" },
      create: {
        breakMinutes: 0,
        placementId: placement.id,
        renderedMinutes: 480,
        reviewedById: adviser.id,
        slug: "ops-time-record",
        status: "approved",
        studentId: student.id,
        timeIn: new Date("2026-06-02T01:00:00.000Z"),
        timeOut: new Date("2026-06-02T09:00:00.000Z"),
        workDate: new Date("2026-06-02T00:00:00.000Z"),
      },
      update: {
        breakMinutes: 0,
        placementId: placement.id,
        renderedMinutes: 480,
        reviewedById: adviser.id,
        status: "approved",
        studentId: student.id,
        timeIn: new Date("2026-06-02T01:00:00.000Z"),
        timeOut: new Date("2026-06-02T09:00:00.000Z"),
        workDate: new Date("2026-06-02T00:00:00.000Z"),
      },
    });

    return { adviser, company, employer, placement, secondAdviser, student };
  } finally {
    await db.$disconnect();
  }
};

export const readAdminOperationsRetainedRecords = async (
  databaseUrl: string
) => {
  const url = guardE2eDatabase(databaseUrl);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const [company, placement, timeRecord] = await Promise.all([
      db.company.findUniqueOrThrow({
        select: { archivedAt: true, registeredName: true, status: true },
        where: { slug: OPS_COMPANY_SLUG },
      }),
      db.placement.findUniqueOrThrow({
        select: { endReason: true, endedAt: true, status: true },
        where: { slug: "ops-placement" },
      }),
      db.timeRecord.findUniqueOrThrow({
        select: { renderedMinutes: true, status: true },
        where: { slug: "ops-time-record" },
      }),
    ]);

    return { company, placement, timeRecord };
  } finally {
    await db.$disconnect();
  }
};

export const makeE2eAdviserAssignmentLatest = async (databaseUrl: string) => {
  const url = guardE2eDatabase(databaseUrl);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    await db.adviserAssignment.update({
      data: { createdAt: new Date("2020-01-01T00:00:00.000Z") },
      where: { slug: opsAdviserAssignmentSlug },
    });
    await db.adviserAssignment.update({
      data: { status: "active" },
      where: { slug: "e2e-adviser-assignment" },
    });
  } finally {
    await db.$disconnect();
  }
};

export const seedOpsPagerPlacements = async (databaseUrl: string) => {
  const url = guardE2eDatabase(databaseUrl);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const institution = await db.institution.findUniqueOrThrow({
      where: { slug: "main" },
    });

    const program = await db.program.findUniqueOrThrow({
      where: { slug: "bsce" },
    });

    const section = await db.section.findUniqueOrThrow({
      where: { slug: "e2e-section-bsce" },
    });

    const adviser = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-adviser" },
    });

    const company = await db.company.findUniqueOrThrow({
      where: { slug: OPS_COMPANY_SLUG },
    });

    const proofFile = await db.file.findUniqueOrThrow({
      where: { slug: "ops-proof-of-acceptance" },
    });

    const pagerIndexes: number[] = [];

    let pagerIndex = 1;

    while (pagerIndex <= OPS_PAGER_COUNT) {
      pagerIndexes.push(pagerIndex);
      pagerIndex += 1;
    }

    await Promise.all(
      pagerIndexes.map(async (index) => {
        const suffix = String(index).padStart(2, "0");
        const studentCode = `OP${String(index).padStart(4, "0")}`;

        const name = deriveDisplayName({
          givenName: "Ops",
          surname: `Pager ${suffix}`,
        });

        const confirmedAt = new Date(opsStart.getTime() + index * 60_000);

        const student = await db.user.upsert({
          where: { slug: `ops-pager-student-${suffix}` },
          create: {
            email: `ops.pager${suffix}@catalyst.seed`,
            emailVerified: true,
            givenName: "Ops",
            institutionId: institution.id,
            name,
            role: "student",
            slug: `ops-pager-student-${suffix}`,
            status: "active",
            surname: `Pager ${suffix}`,
          },
          update: {
            archivedAt: null,
            banned: false,
            email: `ops.pager${suffix}@catalyst.seed`,
            emailVerified: true,
            institutionId: institution.id,
            name,
            role: "student",
            status: "active",
          },
        });

        await db.studentProfile.upsert({
          where: { userId: student.id },
          create: {
            studentId: studentCode,
            userId: student.id,
          },
          update: { studentId: studentCode },
        });

        const externalRequest = await db.externalPlacementRequest.upsert({
          where: { slug: `ops-pager-request-${suffix}` },
          create: {
            companyId: company.id,
            positionTitle: "Ops Pager Intern",
            proofOfAcceptanceFileId: proofFile.id,
            slug: `ops-pager-request-${suffix}`,
            status: "confirmed",
            studentId: student.id,
          },
          update: {
            companyId: company.id,
            positionTitle: "Ops Pager Intern",
            proofOfAcceptanceFileId: proofFile.id,
            status: "confirmed",
          },
        });

        await db.placement.upsert({
          where: { slug: `ops-pager-placement-${suffix}` },
          create: {
            adviserId: adviser.id,
            applicationId: null,
            carryOverMinutes: 0,
            companyId: company.id,
            confirmedAt,
            externalRequestId: externalRequest.id,
            officialStartDate: opsStart,
            positionTitle: "Ops Pager Intern",
            postingId: null,
            programId: program.id,
            requiredHoursSnapshot: 300,
            sectionId: section.id,
            slug: `ops-pager-placement-${suffix}`,
            source: "external",
            status: "active",
            studentId: student.id,
            workArrangement: "onsite",
          },
          update: {
            adviserId: adviser.id,
            applicationId: null,
            carryOverMinutes: 0,
            companyId: company.id,
            confirmedAt,
            externalRequestId: externalRequest.id,
            officialStartDate: opsStart,
            positionTitle: "Ops Pager Intern",
            postingId: null,
            programId: program.id,
            requiredHoursSnapshot: 300,
            sectionId: section.id,
            source: "external",
            status: "active",
            studentId: student.id,
            workArrangement: "onsite",
          },
        });
      })
    );
  } finally {
    await db.$disconnect();
  }
};
