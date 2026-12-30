import { createPrismaClient, deriveDisplayName } from "@catalyst-v2/db";

import { guardE2eDatabase } from "./env";

export const OPS_COMPANY_NAME = "Ops Verified Company";
export const OPS_COMPANY_SLUG = "ops-company";
export const RETIRED_ROUTES_COMPANY_NAME = "Retired Routes Verified Company";
export const OPS_ADVISER_NAME = "Ops Second";
export const OPS_STUDENT_CODE = "OPS001";
export const OPS_PAGER_PAGE_SIZE = 20;
export const OPS_PAGER_COUNT = OPS_PAGER_PAGE_SIZE + 1;

const opsAdviserAssignmentSlug = "ops-adviser-assignment";
const opsStart = new Date("2026-06-01T00:00:00.000Z");
const opsStartDate = "2026-06-01";

type FixtureScope = "ops" | "retired-routes" | "session";

export const seedAdminOperationsFixture = async (
  databaseUrl: string,
  scope: FixtureScope = "ops"
) => {
  const key = (name: string) => `${scope}-${name}`;

  const labels = {
    ops: { studentCode: OPS_STUDENT_CODE, companyName: OPS_COMPANY_NAME },
    "retired-routes": {
      studentCode: "RETR0001",
      companyName: RETIRED_ROUTES_COMPANY_NAME,
    },
    session: {
      studentCode: "SESS0001",
      companyName: "Session Boundary Company",
    },
  };

  const { studentCode, companyName } = labels[scope];
  const employeeId = scope === "ops" ? "OPS-EMP-002" : `${scope}-employee-002`;

  const url = guardE2eDatabase(databaseUrl);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const institution = await db.orm.public.Institution.where({
      slug: "main",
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

    const admin = await db.orm.public.User.where({
      slug: "e2e-admin",
    }).firstOrThrow();

    const adviser = await db.orm.public.User.where({
      slug: "e2e-adviser",
    }).firstOrThrow();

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

      return await db.orm.public.User.upsert({
        create: { slug: parts.slug, ...fields },
        update: fields,
        conflictOn: ["slug"],
      });
    };

    const employer = await opsUser({
      email: `${scope}.employer@catalyst.seed`,
      givenName: "Ops",
      role: "company_representative",
      slug: key("employer"),
      surname: "Company Representative",
    });

    const secondAdviser = await opsUser({
      email: `${scope}.adviser@catalyst.seed`,
      givenName: "Ops",
      role: "adviser",
      slug: key("adviser"),
      surname: "Second",
    });

    const student = await opsUser({
      email: `${scope}.student@catalyst.seed`,
      givenName: "Ops",
      role: "student",
      slug: key("student"),
      surname: "Placement",
    });

    await db.orm.public.StaffProfile.upsert({
      create: {
        employeeId,
        slug: key("adviser-staff"),
        userId: secondAdviser.id,
      },
      update: { employeeId },
      conflictOn: ["userId"],
    });

    await db.orm.public.StudentProfile.upsert({
      create: {
        bio: "Ops e2e seeded student profile.",
        studentId: studentCode,
        userId: student.id,
      },
      update: {
        bio: "Ops e2e seeded student profile.",
        studentId: studentCode,
      },
      conflictOn: ["userId"],
    });

    const proofFile = await db.orm.public.File.upsert({
      create: {
        mimeType: "application/pdf",
        originalFilename: `${scope}-proof-of-acceptance.pdf`,
        sizeBytes: 1024n,
        slug: key("proof-of-acceptance"),
        storageKey: `seed/${scope}/proof-of-acceptance.pdf`,
        uploadedById: admin.id,
      },
      update: { uploadedById: admin.id },
      conflictOn: ["slug"],
    });

    const companyFields = {
      address: "Ops Address 1, Bocaue, Bulacan",
      archivedAt: null,
      contactEmail: `${scope}.company@example.com`,
      contactPhone: "09000000002",
      description: "Ops e2e seeded company.",
      employerUserId: employer.id,
      industry: "Civil Engineering",
      institutionId: institution.id,
      registrationNumber: scope === "ops" ? "OPS-SEC-001" : `${scope}-sec-001`,
      registeredName: companyName,
      source: "employer_registered" as const,
      status: "verified" as const,
      submittedById: employer.id,
      verifiedAt: opsStart,
      verifiedById: admin.id,
      website: null,
    };

    const company = await db.orm.public.Company.upsert({
      create: { slug: key("company"), ...companyFields },
      update: companyFields,
      conflictOn: ["slug"],
    });

    await db.orm.public.CompanyRepresentative.upsert({
      create: {
        companyId: company.id,
        email: employer.email,
        fullName: "Ops Representative",
        isAuthorizedRepresentative: true,
        jobTitle: "Operations Manager",
        slug: key("company-representative"),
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
      conflictOn: ["slug"],
    });

    if (scope === "ops") {
      await db.orm.public.AuditLog.where({
        action: "company.verified",
        entitySlug: OPS_COMPANY_SLUG,
        entityType: "company",
      }).deleteAll();
      await db.orm.public.AuditLog.create({
        action: "company.verified",
        actorId: admin.id,
        actorRole: "admin",
        entityId: company.id,
        entitySlug: OPS_COMPANY_SLUG,
        entityType: "company",
        newValues: { outcome: "done" },
        reason: "Ops e2e seeded verification.",
      });

      await db.orm.public.AdviserAssignment.upsert({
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
        conflictOn: ["slug"],
      });
    }

    const enrollment = await db.orm.public.Enrollment.upsert({
      create: {
        programId: program.id,
        sectionId: section.id,
        slug: key("enrollment"),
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
      conflictOn: ["studentId", "termId"],
    });

    const externalRequest = await db.orm.public.ExternalPlacementRequest.upsert(
      {
        create: {
          companyId: company.id,
          enrollmentId: enrollment.id,
          positionTitle: "Ops OJT Intern",
          proofOfAcceptanceFileId: proofFile.id,
          slug: key("external-request"),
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
        conflictOn: ["slug"],
      }
    );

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
      officialStartDate: opsStartDate,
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

    const placement = await db.orm.public.Placement.upsert({
      create: { slug: key("placement"), ...placementFields },
      update: placementFields,
      conflictOn: ["slug"],
    });

    await db.orm.public.TimeRecord.upsert({
      create: {
        breakMinutes: 0,
        placementId: placement.id,
        renderedMinutes: 480,
        reviewedById: adviser.id,
        slug: key("time-record"),
        status: "approved",
        studentId: student.id,
        timeIn: new Date("2026-06-02T01:00:00.000Z"),
        timeOut: new Date("2026-06-02T09:00:00.000Z"),
        workDate: "2026-06-02",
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
        workDate: "2026-06-02",
      },
      conflictOn: ["slug"],
    });

    return { adviser, company, employer, placement, secondAdviser, student };
  } finally {
    await db.close();
  }
};

export const readAdminOperationsRetainedRecords = async (
  databaseUrl: string,
  scope: FixtureScope
) => {
  const url = guardE2eDatabase(databaseUrl);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const [company, placement, timeRecord] = await Promise.all([
      db.orm.public.Company.where({ slug: `${scope}-company` })
        .select("archivedAt", "registeredName", "status")
        .firstOrThrow(),
      db.orm.public.Placement.where({ slug: `${scope}-placement` })
        .select("endReason", "endedAt", "status")
        .firstOrThrow(),
      db.orm.public.TimeRecord.where({ slug: `${scope}-time-record` })
        .select("renderedMinutes", "status")
        .firstOrThrow(),
    ]);

    return { company, placement, timeRecord };
  } finally {
    await db.close();
  }
};

export const makeE2eAdviserAssignmentLatest = async (databaseUrl: string) => {
  const url = guardE2eDatabase(databaseUrl);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    await db.orm.public.AdviserAssignment.where({
      slug: opsAdviserAssignmentSlug,
    }).updateFirst({ createdAt: new Date("2020-01-01T00:00:00.000Z") });
    await db.orm.public.AdviserAssignment.where({
      slug: "e2e-adviser-assignment",
    }).updateFirst({ status: "active" });
  } finally {
    await db.close();
  }
};

export const seedOpsPagerPlacements = async (databaseUrl: string) => {
  const url = guardE2eDatabase(databaseUrl);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const institution = await db.orm.public.Institution.where({
      slug: "main",
    }).firstOrThrow();

    const program = await db.orm.public.Program.where({
      slug: "bsce",
    }).firstOrThrow();

    const section = await db.orm.public.Section.where({
      slug: "e2e-section-bsce",
    }).firstOrThrow();

    const adviser = await db.orm.public.User.where({
      slug: "e2e-adviser",
    }).firstOrThrow();

    const company = await db.orm.public.Company.where({
      slug: OPS_COMPANY_SLUG,
    }).firstOrThrow();

    const proofFile = await db.orm.public.File.where({
      slug: "ops-proof-of-acceptance",
    }).firstOrThrow();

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

        const student = await db.orm.public.User.upsert({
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
          conflictOn: ["slug"],
        });

        await db.orm.public.StudentProfile.upsert({
          create: {
            studentId: studentCode,
            userId: student.id,
          },
          update: { studentId: studentCode },
          conflictOn: ["userId"],
        });

        const externalRequest =
          await db.orm.public.ExternalPlacementRequest.upsert({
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
            conflictOn: ["slug"],
          });

        await db.orm.public.Placement.upsert({
          create: {
            adviserId: adviser.id,
            applicationId: null,
            carryOverMinutes: 0,
            companyId: company.id,
            confirmedAt,
            externalRequestId: externalRequest.id,
            officialStartDate: opsStartDate,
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
            officialStartDate: opsStartDate,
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
          conflictOn: ["slug"],
        });
      })
    );
  } finally {
    await db.close();
  }
};
