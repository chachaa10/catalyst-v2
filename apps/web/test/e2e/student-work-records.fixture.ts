import { createPrismaClient } from "@catalyst-v2/db";

import type { AuthRoleUser } from "./auth-roles.fixture";
import { seedAuthRolesFixture } from "./auth-roles.fixture";
import { guardE2eDatabase } from "./env";

export const STUDENT_WORK_RECORDS_EMAIL = "workrecords.student@catalyst.seed";
export const STUDENT_WORK_RECORDS_PASSWORD = "StudentWorkRecords1234!";

export const STUDENT_WORK_RECORDS_PLACEMENT =
  "e2e-student-workrecords-placement";

export const STUDENT_WORK_RECORDS_COMPANY = "E2E Student Work Records Company";

export const STUDENT_WORK_RECORDS_USER: AuthRoleUser = {
  email: STUDENT_WORK_RECORDS_EMAIL,
  givenName: "Work Records",
  home: "/student",
  name: "Work Records Student",
  password: STUDENT_WORK_RECORDS_PASSWORD,
  role: "student",
  slug: "e2e-student-workrecords",
  surname: "Student",
};

const MOA_REQUIREMENT_SLUG = "moa-e2e-student-workrecords";
const MOA_TEMPLATE_FILE_SLUG = "e2e-student-workrecords-moa-template-file";
const MOA_TEMPLATE_SLUG = "e2e-student-workrecords-moa-template";

const ENDORSEMENT_REQUIREMENT_SLUG =
  "endorsement-letter-e2e-student-workrecords";

const FALLBACK_REQUIREMENT_SLUG = "endorsement-letter-e2e-workrecords-fallback";

const ENDORSEMENT_GENERAL_FILE_SLUG =
  "e2e-student-workrecords-endorsement-general-file";

const ENDORSEMENT_NAMED_FILE_SLUG =
  "e2e-student-workrecords-endorsement-named-file";

const OVERTIME_FILE_SLUG = "e2e-student-workrecords-overtime-file";
const COMPANY_SLUG = "e2e-student-workrecords-company";
const ENROLLMENT_SLUG = "e2e-student-workrecords-enrollment";

export const seedStudentWorkRecordsFixture = async (
  databaseUrl: string,
  graduate = false
) => {
  const url = guardE2eDatabase(databaseUrl);

  const account = graduate
    ? {
        ...STUDENT_WORK_RECORDS_USER,
        email: "graduate@catalyst.seed",
        slug: "graduate-journey",
      }
    : STUDENT_WORK_RECORDS_USER;

  const placementSlug = graduate
    ? "graduate-journey-placement"
    : STUDENT_WORK_RECORDS_PLACEMENT;

  const { users } = await seedAuthRolesFixture(url, [account]);

  const student = users.find((user) => user.slug === account.slug);

  if (student === undefined) {
    throw new Error("Missing student for the work records fixture.");
  }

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

    const adviser = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-adviser" },
    });

    const existingPlacement = await db.placement.findUnique({
      where: { slug: placementSlug },
      select: { id: true },
    });

    if (!graduate) {
      if (existingPlacement !== null) {
        await db.documentSubmission.deleteMany({
          where: { placementId: existingPlacement.id },
        });
        await db.placementLedger.deleteMany({
          where: { placementId: existingPlacement.id },
        });
        await db.placementMoaProposal.deleteMany({
          where: { placementId: existingPlacement.id },
        });
        await db.placementMoaCoverage.deleteMany({
          where: { placementId: existingPlacement.id },
        });
        await db.placementHold.deleteMany({
          where: { placementId: existingPlacement.id },
        });
        await db.overtimeAuthorization.deleteMany({
          where: { placementId: existingPlacement.id },
        });
        await db.timeRecord.deleteMany({
          where: { placementId: existingPlacement.id },
        });
        await db.placement.delete({ where: { id: existingPlacement.id } });
      }

      await db.requirementTemplate.deleteMany({
        where: {
          requirement: {
            slug: {
              in: [
                MOA_REQUIREMENT_SLUG,
                ENDORSEMENT_REQUIREMENT_SLUG,
                FALLBACK_REQUIREMENT_SLUG,
              ],
            },
          },
        },
      });
      await db.requirement.deleteMany({
        where: {
          slug: {
            in: [
              MOA_REQUIREMENT_SLUG,
              ENDORSEMENT_REQUIREMENT_SLUG,
              FALLBACK_REQUIREMENT_SLUG,
            ],
          },
        },
      });
    }

    await db.studentProfile.upsert({
      where: { userId: student.id },
      create: {
        studentId: graduate ? "20269992" : "20269991",
        userId: student.id,
      },
      update: { studentId: graduate ? "20269992" : "20269991" },
    });

    await db.enrollment.deleteMany({ where: { studentId: student.id } });

    const enrollment = await db.enrollment.create({
      data: {
        programId: program.id,
        sectionId: section.id,
        slug: graduate ? "graduate-enrollment" : ENROLLMENT_SLUG,
        status: "enrolled",
        studentId: student.id,
        termId: term.id,
        yearLevel: 3,
      },
    });

    const company = await db.company.upsert({
      where: { slug: COMPANY_SLUG },
      create: {
        address: "Manila",
        contactEmail: "hr@student-workrecords.seed",
        contactPhone: "02-8123-4567",
        industry: "Technology",
        institutionId: institution.id,
        registeredName: STUDENT_WORK_RECORDS_COMPANY,
        slug: COMPANY_SLUG,
        source: "employer_registered",
        status: "verified",
      },
      update: {
        archivedAt: null,
        contactEmail: "hr@student-workrecords.seed",
        contactPhone: "02-8123-4567",
        institutionId: institution.id,
        registeredName: STUDENT_WORK_RECORDS_COMPANY,
        status: "verified",
      },
    });

    const placement = await db.placement.create({
      data: {
        adviserId: adviser.id,
        companyId: company.id,
        confirmedAt: new Date("2026-10-20T00:00:00.000Z"),
        creditCeilingHoursSnapshot: 20,
        enrollmentId: enrollment.id,
        officialCompletionDate: new Date("2026-12-18T00:00:00.000Z"),
        officialStartDate: new Date("2026-11-02T00:00:00.000Z"),
        pefThresholdHoursSnapshot: 10,
        positionTitle: "Student Work Records Intern",
        programId: program.id,
        requiredHoursSnapshot: 20,
        schedule: "Monday to Friday 8:00 AM to 5:00 PM",
        sectionId: section.id,
        slug: placementSlug,
        source: "internal",
        status: "active",
        studentId: student.id,
        supervisorContact: "02-8123-4568",
        supervisorName: "Rosa Supervisor",
      },
    });

    if (graduate) {
      return { student, placementSlug };
    }

    await db.placementMoaCoverage.create({
      data: {
        agreementReference: "E2E-MOA-2026",
        companyId: company.id,
        coveredFrom: new Date("2026-11-02T00:00:00.000Z"),
        coveredProgramId: program.id,
        coveredUntil: new Date("2026-12-31T00:00:00.000Z"),
        coveredWorkplace: null,
        isActive: true,
        notarized: true,
        placementId: placement.id,
        slug: "e2e-student-workrecords-moa-coverage",
        verifiedAt: new Date("2026-10-25T00:00:00.000Z"),
        verifiedById: adviser.id,
      },
    });

    const initialRequirement = {
      createdById: adviser.id,
      isCurrent: true,
      isRequired: true,
      name: "Student work records initial clearance",
      scopeProgramId: program.id,
      scopeSectionId: section.id,
      scopeTermId: term.id,
      scopeYearLevel: 3,
      slug: "e2e-student-workrecords-initial-requirement",
      stage: "pre_deployment",
      status: "active",
      submissionMode: "digital",
    } as const;

    await db.requirement.upsert({
      where: { slug: initialRequirement.slug },
      create: initialRequirement,
      update: initialRequirement,
    });

    const preDeploymentRequirements = await db.requirement.findMany({
      select: { id: true },
      where: {
        isCurrent: true,
        isRequired: true,
        stage: "pre_deployment",
        status: "active",
        AND: [
          { OR: [{ scopeTermId: null }, { scopeTermId: term.id }] },
          { OR: [{ scopeProgramId: null }, { scopeProgramId: program.id }] },
          { OR: [{ scopeYearLevel: null }, { scopeYearLevel: 3 }] },
          {
            OR: [{ scopeSectionId: null }, { scopeSectionId: section.id }],
          },
        ],
      },
    });

    if (preDeploymentRequirements.length > 0) {
      const evidenceFile = await db.file.upsert({
        where: { slug: "e2e-student-workrecords-initial-clearance" },
        create: {
          mimeType: "application/pdf",
          originalFilename: "initial-clearance.pdf",
          scanStatus: "clean",
          sizeBytes: 1024n,
          slug: "e2e-student-workrecords-initial-clearance",
          storageKey: "e2e/student-workrecords/initial-clearance.pdf",
          uploadedById: student.id,
        },
        update: {
          scanStatus: "clean",
          uploadedById: student.id,
        },
      });

      await Promise.all(
        preDeploymentRequirements.map(async (requirement) => {
          const submission = await db.documentSubmission.create({
            data: {
              placementId: placement.id,
              requirementId: requirement.id,
              slug: `e2e-student-workrecords-clearance-${String(requirement.id)}`,
              status: "approved",
              studentId: student.id,
              submittedAt: new Date("2026-10-28T00:00:00.000Z"),
              reviewedAt: new Date("2026-10-29T00:00:00.000Z"),
              reviewedById: adviser.id,
            },
            select: { id: true },
          });

          const version = await db.documentSubmissionVersion.create({
            data: {
              fileId: evidenceFile.id,
              slug: `e2e-student-workrecords-clearance-version-${String(requirement.id)}`,
              submissionId: submission.id,
              uploadedById: student.id,
              versionNo: 1,
            },
            select: { id: true },
          });

          await db.documentSubmission.update({
            data: { approvedVersionId: version.id },
            where: { id: submission.id },
          });
        })
      );
    }

    await db.timeRecord.createMany({
      data: [
        {
          breakMinutes: 60,
          placementId: placement.id,
          renderedMinutes: 480,
          slug: "e2e-student-workrecords-time-approved-1",
          status: "approved",
          studentId: student.id,
          timeIn: new Date("2026-11-02T00:00:00.000Z"),
          timeOut: new Date("2026-11-02T09:00:00.000Z"),
          workDate: new Date("2026-11-02T00:00:00.000Z"),
        },
        {
          breakMinutes: 0,
          placementId: placement.id,
          renderedMinutes: 600,
          slug: "e2e-student-workrecords-time-approved-2",
          status: "approved",
          studentId: student.id,
          timeIn: new Date("2026-11-03T00:00:00.000Z"),
          timeOut: new Date("2026-11-03T10:00:00.000Z"),
          workDate: new Date("2026-11-03T00:00:00.000Z"),
        },
        {
          breakMinutes: 0,
          placementId: placement.id,
          renderedMinutes: 60,
          slug: "e2e-student-workrecords-time-draft",
          status: "draft",
          studentId: student.id,
          timeIn: new Date("2026-11-04T00:00:00.000Z"),
          timeOut: new Date("2026-11-04T01:00:00.000Z"),
          workDate: new Date("2026-11-04T00:00:00.000Z"),
        },
      ],
    });

    const overtimeFile = await db.file.upsert({
      where: { slug: OVERTIME_FILE_SLUG },
      create: {
        mimeType: "application/pdf",
        originalFilename: "signed-overtime-letter.pdf",
        scanStatus: "clean",
        sizeBytes: 2048n,
        slug: OVERTIME_FILE_SLUG,
        storageKey: "e2e/student-workrecords/overtime-letter.pdf",
        uploadedById: student.id,
      },
      update: {
        originalFilename: "signed-overtime-letter.pdf",
        scanStatus: "clean",
        uploadedById: student.id,
      },
    });

    await db.overtimeAuthorization.create({
      data: {
        conditions: "Approved by shift supervisor.",
        coveredFrom: new Date("2026-11-03T00:00:00.000Z"),
        coveredUntil: null,
        documentId: overtimeFile.id,
        maxMinutes: 120,
        placementId: placement.id,
        slug: "e2e-student-workrecords-overtime",
        status: "pending",
        studentId: student.id,
        submittedAt: new Date("2026-11-05T00:00:00.000Z"),
      },
    });

    await db.placementHold.create({
      data: {
        createdById: adviser.id,
        endsOn: new Date("2026-12-08T00:00:00.000Z"),
        placementId: placement.id,
        reason: "Company safety drill closed the host office.",
        slug: "e2e-student-workrecords-hold",
        source: "company",
        startsOn: new Date("2026-12-07T00:00:00.000Z"),
        status: "active",
      },
    });

    const templateFile = await db.file.upsert({
      where: { slug: MOA_TEMPLATE_FILE_SLUG },
      create: {
        mimeType: "application/pdf",
        originalFilename: "School-MOA-Template.pdf",
        scanStatus: "clean",
        sizeBytes: 4096n,
        slug: MOA_TEMPLATE_FILE_SLUG,
        storageKey: "e2e/student-workrecords/moa-template.pdf",
        uploadedById: adviser.id,
      },
      update: {
        originalFilename: "School-MOA-Template.pdf",
        scanStatus: "clean",
        uploadedById: adviser.id,
      },
    });

    const requirement = await db.requirement.create({
      data: {
        createdById: adviser.id,
        instructions: "Use the blank school MOA template.",
        isCurrent: true,
        isRequired: true,
        name: "Memorandum of Agreement (MOA)",
        scopeProgramId: program.id,
        scopeSectionId: section.id,
        scopeTermId: term.id,
        scopeYearLevel: 3,
        slug: MOA_REQUIREMENT_SLUG,
        stage: "during",
        status: "active",
      },
    });

    await db.requirementTemplate.create({
      data: {
        fileId: templateFile.id,
        requirementId: requirement.id,
        slug: MOA_TEMPLATE_SLUG,
        uploadedById: adviser.id,
        versionNo: 1,
      },
    });

    const generalFile = await db.file.upsert({
      where: { slug: ENDORSEMENT_GENERAL_FILE_SLUG },
      create: {
        mimeType: "application/pdf",
        originalFilename: "General-Endorsement-Letter.pdf",
        scanStatus: "clean",
        sizeBytes: 4096n,
        slug: ENDORSEMENT_GENERAL_FILE_SLUG,
        storageKey: "e2e/student-workrecords/endorsement-general.pdf",
        uploadedById: adviser.id,
      },
      update: {
        originalFilename: "General-Endorsement-Letter.pdf",
        scanStatus: "clean",
        uploadedById: adviser.id,
      },
    });

    const namedFile = await db.file.upsert({
      where: { slug: ENDORSEMENT_NAMED_FILE_SLUG },
      create: {
        mimeType: "application/pdf",
        originalFilename: "Named-Endorsement-Letter.pdf",
        scanStatus: "clean",
        sizeBytes: 4096n,
        slug: ENDORSEMENT_NAMED_FILE_SLUG,
        storageKey: "e2e/student-workrecords/endorsement-named.pdf",
        uploadedById: adviser.id,
      },
      update: {
        originalFilename: "Named-Endorsement-Letter.pdf",
        scanStatus: "clean",
        uploadedById: adviser.id,
      },
    });

    const endorsement = await db.requirement.create({
      data: {
        createdById: adviser.id,
        instructions:
          "Use the endorsement letter assigned for your application.",
        isCurrent: true,
        isRequired: false,
        name: "Endorsement Letter",
        scopeProgramId: program.id,
        scopeSectionId: section.id,
        scopeTermId: term.id,
        scopeYearLevel: 3,
        slug: ENDORSEMENT_REQUIREMENT_SLUG,
        stage: "during",
        status: "active",
      },
    });

    const fallback = await db.requirement.create({
      data: {
        createdById: adviser.id,
        instructions: "Fallback endorsement for unassigned sections.",
        isCurrent: true,
        isRequired: false,
        name: "Default endorsement letter",
        slug: FALLBACK_REQUIREMENT_SLUG,
        stage: "during",
        status: "active",
      },
    });

    await db.requirementTemplate.createMany({
      data: [
        {
          fileId: generalFile.id,
          requirementId: endorsement.id,
          slug: "e2e-student-workrecords-endorsement-general",
          uploadedById: adviser.id,
          variant: "general",
          versionNo: 1,
        },
        {
          fileId: namedFile.id,
          requirementId: endorsement.id,
          slug: "e2e-student-workrecords-endorsement-named",
          uploadedById: adviser.id,
          variant: "named",
          versionNo: 2,
        },
        {
          fileId: namedFile.id,
          requirementId: fallback.id,
          slug: "e2e-student-workrecords-endorsement-fallback",
          uploadedById: adviser.id,
          variant: "named",
          versionNo: 3,
        },
      ],
    });

    return {
      placementSlug: STUDENT_WORK_RECORDS_PLACEMENT,
      student,
    };
  } finally {
    await db.$disconnect();
  }
};
