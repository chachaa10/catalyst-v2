import { randomUUID } from "node:crypto";

import { createPrismaClient } from "@catalyst-v2/db";

import { and, or } from "../orm-client";
import type { AuthRoleUser } from "./auth-roles.fixture";
import { seedAuthRolesFixture } from "./auth-roles.fixture";
import { guardE2eDatabase } from "./env";

export const STUDENT_WORK_RECORDS_PASSWORD = "StudentWorkRecords1234!";

export const STUDENT_WORK_RECORDS_COMPANY = "E2E Student Work Records Company";

export const seedStudentWorkRecordsFixture = async (
  databaseUrl: string,
  graduate = false
) => {
  const url = guardE2eDatabase(databaseUrl);
  const runKey = randomUUID().slice(0, 8);

  const account: AuthRoleUser = graduate
    ? {
        email: `graduate.${runKey}@catalyst.seed`,
        givenName: "Work Records",
        home: "/student",
        name: "Work Records Student",
        password: STUDENT_WORK_RECORDS_PASSWORD,
        role: "student",
        slug: `graduate-journey-${runKey}`,
        surname: "Student",
      }
    : {
        email: `workrecords.student.${runKey}@catalyst.seed`,
        givenName: "Work Records",
        home: "/student",
        name: "Work Records Student",
        password: STUDENT_WORK_RECORDS_PASSWORD,
        role: "student",
        slug: `e2e-student-workrecords-${runKey}`,
        surname: "Student",
      };

  const placementSlug = graduate
    ? `graduate-journey-placement-${runKey}`
    : `e2e-student-workrecords-placement-${runKey}`;

  const MOA_REQUIREMENT_SLUG = `moa-e2e-student-workrecords-${runKey}`;
  const MOA_TEMPLATE_FILE_SLUG = `e2e-student-workrecords-moa-template-file-${runKey}`;
  const MOA_TEMPLATE_SLUG = `e2e-student-workrecords-moa-template-${runKey}`;
  const ENDORSEMENT_REQUIREMENT_SLUG = `endorsement-letter-e2e-student-workrecords-${runKey}`;
  const FALLBACK_REQUIREMENT_SLUG = `endorsement-letter-e2e-workrecords-fallback-${runKey}`;
  const ENDORSEMENT_GENERAL_FILE_SLUG = `e2e-student-workrecords-endorsement-general-file-${runKey}`;
  const ENDORSEMENT_NAMED_FILE_SLUG = `e2e-student-workrecords-endorsement-named-file-${runKey}`;
  const OVERTIME_FILE_SLUG = `e2e-student-workrecords-overtime-file-${runKey}`;
  const COMPANY_SLUG = `e2e-student-workrecords-company-${runKey}`;

  const ENROLLMENT_SLUG = graduate
    ? `graduate-enrollment-${runKey}`
    : `e2e-student-workrecords-enrollment-${runKey}`;

  const SECTION_SLUG = `e2e-section-workrecords-${runKey}`;
  const ADVISER_ASSIGNMENT_SLUG = `e2e-student-workrecords-adviser-assignment-${runKey}`;

  const { users } = await seedAuthRolesFixture(url, [account]);

  const student = users.find((user) => user.slug === account.slug);

  if (student === undefined) {
    throw new Error("Missing student for the work records fixture.");
  }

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

    const section = await db.orm.public.Section.create({
      generatedName: `WR-${runKey}`,
      programId: program.id,
      sectionIdentifier: `WR${runKey.slice(0, 6).toUpperCase()}`,
      slug: SECTION_SLUG,
      termId: term.id,
      yearLevel: 3,
    });

    const adviser = await db.orm.public.User.where({
      slug: "e2e-adviser",
    }).firstOrThrow();

    const admin = await db.orm.public.User.where({
      slug: "e2e-admin",
    }).firstOrThrow();

    await db.orm.public.AdviserAssignment.create({
      adviserId: adviser.id,
      assignedById: admin.id,
      programId: program.id,
      sectionId: section.id,
      slug: ADVISER_ASSIGNMENT_SLUG,
      status: "active",
      termId: term.id,
      yearLevel: 3,
    });

    const studentId = `8${String(
      Number.parseInt(runKey.slice(0, 7), 16) % 10_000_000
    ).padStart(7, "0")}`;

    await db.orm.public.StudentProfile.upsert({
      create: { studentId, userId: student.id },
      update: { studentId },
      conflictOn: ["userId"],
    });

    const enrollment = await db.orm.public.Enrollment.create({
      programId: program.id,
      sectionId: section.id,
      slug: ENROLLMENT_SLUG,
      status: "enrolled",
      studentId: student.id,
      termId: term.id,
      yearLevel: 3,
    });

    const company = await db.orm.public.Company.upsert({
      create: {
        address: "Manila",
        contactEmail: `hr.${runKey}@student-workrecords.seed`,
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
        contactEmail: `hr.${runKey}@student-workrecords.seed`,
        contactPhone: "02-8123-4567",
        institutionId: institution.id,
        registeredName: STUDENT_WORK_RECORDS_COMPANY,
        status: "verified",
      },
      conflictOn: ["slug"],
    });

    const placement = await db.orm.public.Placement.create({
      adviserId: adviser.id,
      companyId: company.id,
      confirmedAt: new Date("2026-10-20T00:00:00.000Z"),
      creditCeilingHoursSnapshot: 20,
      enrollmentId: enrollment.id,
      officialCompletionDate: "2026-12-18",
      officialStartDate: "2026-11-02",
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
    });

    if (graduate) {
      return {
        companyName: STUDENT_WORK_RECORDS_COMPANY,
        credentials: account,
        moaRequirementSlug: MOA_REQUIREMENT_SLUG,
        placementSlug,
        runKey,
        student,
      };
    }

    await db.orm.public.PlacementMoaCoverage.create({
      agreementReference: "E2E-MOA-2026",
      companyId: company.id,
      coveredFrom: "2026-11-02",
      coveredProgramId: program.id,
      coveredUntil: "2026-12-31",
      coveredWorkplace: null,
      isActive: true,
      notarized: true,
      placementId: placement.id,
      slug: `e2e-student-workrecords-moa-coverage-${runKey}`,
      verifiedAt: new Date("2026-10-25T00:00:00.000Z"),
      verifiedById: adviser.id,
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
      slug: `e2e-student-workrecords-initial-requirement-${runKey}`,
      stage: "pre_deployment",
      status: "active",
      submissionMode: "digital",
    } as const;

    await db.orm.public.Requirement.upsert({
      create: initialRequirement,
      update: initialRequirement,
      conflictOn: ["slug"],
    });

    const preDeploymentRequirements = await db.orm.public.Requirement.where({
      isCurrent: true,
      isRequired: true,
      stage: "pre_deployment",
      status: "active",
    })
      .where((x) =>
        and(
          x.isCurrent.eq(true),
          x.isRequired.eq(true),
          x.stage.eq("pre_deployment"),
          x.status.eq("active"),
          and(
            or(x.scopeTermId.eq(null), x.scopeTermId.eq(term.id)),
            or(x.scopeProgramId.eq(null), x.scopeProgramId.eq(program.id)),
            or(x.scopeYearLevel.eq(null), x.scopeYearLevel.eq(3)),
            or(x.scopeSectionId.eq(null), x.scopeSectionId.eq(section.id))
          )
        )
      )
      .select("id")
      .all();

    if (preDeploymentRequirements.length > 0) {
      const evidenceFile = await db.orm.public.File.upsert({
        create: {
          mimeType: "application/pdf",
          originalFilename: "initial-clearance.pdf",
          scanStatus: "clean",
          sizeBytes: 1024n,
          slug: `e2e-student-workrecords-initial-clearance-${runKey}`,
          storageKey: `e2e/student-workrecords/${runKey}/initial-clearance.pdf`,
          uploadedById: student.id,
        },
        update: {
          scanStatus: "clean",
          uploadedById: student.id,
        },
        conflictOn: ["slug"],
      });

      await Promise.all(
        preDeploymentRequirements.map(async (requirement) => {
          const submission = await db.orm.public.DocumentSubmission.select(
            "id"
          ).create({
            placementId: placement.id,
            requirementId: requirement.id,
            slug: `e2e-student-workrecords-clearance-${String(requirement.id)}`,
            status: "approved",
            studentId: student.id,
            submittedAt: new Date("2026-10-28T00:00:00.000Z"),
            reviewedAt: new Date("2026-10-29T00:00:00.000Z"),
            reviewedById: adviser.id,
          });

          const version = await db.orm.public.DocumentSubmissionVersion.select(
            "id"
          ).create({
            fileId: evidenceFile.id,
            slug: `e2e-student-workrecords-clearance-version-${String(requirement.id)}`,
            submissionId: submission.id,
            uploadedById: student.id,
            versionNo: 1,
          });

          await db.orm.public.DocumentSubmission.where({
            id: submission.id,
          }).updateFirst({ approvedVersionId: version.id });
        })
      );
    }

    await db.orm.public.TimeRecord.createAll([
      {
        breakMinutes: 60,
        placementId: placement.id,
        renderedMinutes: 480,
        slug: `e2e-student-workrecords-time-approved-1-${runKey}`,
        status: "approved",
        studentId: student.id,
        timeIn: new Date("2026-11-02T00:00:00.000Z"),
        timeOut: new Date("2026-11-02T09:00:00.000Z"),
        workDate: "2026-11-02",
      },
      {
        breakMinutes: 0,
        placementId: placement.id,
        renderedMinutes: 600,
        slug: `e2e-student-workrecords-time-approved-2-${runKey}`,
        status: "approved",
        studentId: student.id,
        timeIn: new Date("2026-11-03T00:00:00.000Z"),
        timeOut: new Date("2026-11-03T10:00:00.000Z"),
        workDate: "2026-11-03",
      },
      {
        breakMinutes: 0,
        placementId: placement.id,
        renderedMinutes: 60,
        slug: `e2e-student-workrecords-time-draft-${runKey}`,
        status: "draft",
        studentId: student.id,
        timeIn: new Date("2026-11-04T00:00:00.000Z"),
        timeOut: new Date("2026-11-04T01:00:00.000Z"),
        workDate: "2026-11-04",
      },
    ]);

    const overtimeFile = await db.orm.public.File.upsert({
      create: {
        mimeType: "application/pdf",
        originalFilename: "signed-overtime-letter.pdf",
        scanStatus: "clean",
        sizeBytes: 2048n,
        slug: OVERTIME_FILE_SLUG,
        storageKey: `e2e/student-workrecords/${runKey}/overtime-letter.pdf`,
        uploadedById: student.id,
      },
      update: {
        originalFilename: "signed-overtime-letter.pdf",
        scanStatus: "clean",
        uploadedById: student.id,
      },
      conflictOn: ["slug"],
    });

    await db.orm.public.OvertimeAuthorization.create({
      conditions: "Approved by shift supervisor.",
      coveredFrom: "2026-11-03",
      coveredUntil: null,
      documentId: overtimeFile.id,
      maxMinutes: 120,
      placementId: placement.id,
      slug: `e2e-student-workrecords-overtime-${runKey}`,
      status: "pending",
      studentId: student.id,
      submittedAt: new Date("2026-11-05T00:00:00.000Z"),
    });

    await db.orm.public.PlacementHold.create({
      createdById: adviser.id,
      endsOn: "2026-12-08",
      placementId: placement.id,
      reason: "Company safety drill closed the host office.",
      slug: `e2e-student-workrecords-hold-${runKey}`,
      source: "company",
      startsOn: "2026-12-07",
      status: "active",
    });

    const templateFile = await db.orm.public.File.upsert({
      create: {
        mimeType: "application/pdf",
        originalFilename: "School-MOA-Template.pdf",
        scanStatus: "clean",
        sizeBytes: 4096n,
        slug: MOA_TEMPLATE_FILE_SLUG,
        storageKey: `e2e/student-workrecords/${runKey}/moa-template.pdf`,
        uploadedById: adviser.id,
      },
      update: {
        originalFilename: "School-MOA-Template.pdf",
        scanStatus: "clean",
        uploadedById: adviser.id,
      },
      conflictOn: ["slug"],
    });

    const requirement = await db.orm.public.Requirement.create({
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
    });

    await db.orm.public.RequirementTemplate.create({
      fileId: templateFile.id,
      requirementId: requirement.id,
      slug: MOA_TEMPLATE_SLUG,
      uploadedById: adviser.id,
      versionNo: 1,
    });

    const generalFile = await db.orm.public.File.upsert({
      create: {
        mimeType: "application/pdf",
        originalFilename: "General-Endorsement-Letter.pdf",
        scanStatus: "clean",
        sizeBytes: 4096n,
        slug: ENDORSEMENT_GENERAL_FILE_SLUG,
        storageKey: `e2e/student-workrecords/${runKey}/endorsement-general.pdf`,
        uploadedById: adviser.id,
      },
      update: {
        originalFilename: "General-Endorsement-Letter.pdf",
        scanStatus: "clean",
        uploadedById: adviser.id,
      },
      conflictOn: ["slug"],
    });

    const namedFile = await db.orm.public.File.upsert({
      create: {
        mimeType: "application/pdf",
        originalFilename: "Named-Endorsement-Letter.pdf",
        scanStatus: "clean",
        sizeBytes: 4096n,
        slug: ENDORSEMENT_NAMED_FILE_SLUG,
        storageKey: `e2e/student-workrecords/${runKey}/endorsement-named.pdf`,
        uploadedById: adviser.id,
      },
      update: {
        originalFilename: "Named-Endorsement-Letter.pdf",
        scanStatus: "clean",
        uploadedById: adviser.id,
      },
      conflictOn: ["slug"],
    });

    const endorsement = await db.orm.public.Requirement.create({
      createdById: adviser.id,
      instructions: "Use the endorsement letter assigned for your application.",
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
    });

    const oldFallbacks = await db.orm.public.Requirement.where((x) =>
      x.slug.like("endorsement-letter-e2e-workrecords-fallback%")
    )
      .select("id")
      .all();

    const oldFallbackIds = oldFallbacks.map((row) => row.id);

    if (oldFallbackIds.length > 0) {
      await db.orm.public.DocumentSubmission.where((x) =>
        x.requirementId.in(oldFallbackIds)
      ).deleteAll();
      await db.orm.public.RequirementTemplate.where((x) =>
        x.requirementId.in(oldFallbackIds)
      ).deleteAll();
      await db.orm.public.Requirement.where((x) =>
        x.id.in(oldFallbackIds)
      ).deleteAll();
    }

    const fallback = await db.orm.public.Requirement.create({
      createdById: adviser.id,
      instructions: "Fallback endorsement for unassigned sections.",
      isCurrent: true,
      isRequired: false,
      name: "Default endorsement letter",
      slug: FALLBACK_REQUIREMENT_SLUG,
      stage: "during",
      status: "active",
    });

    await db.orm.public.RequirementTemplate.createAll([
      {
        fileId: generalFile.id,
        requirementId: endorsement.id,
        slug: `e2e-student-workrecords-endorsement-general-${runKey}`,
        uploadedById: adviser.id,
        variant: "general",
        versionNo: 1,
      },
      {
        fileId: namedFile.id,
        requirementId: endorsement.id,
        slug: `e2e-student-workrecords-endorsement-named-${runKey}`,
        uploadedById: adviser.id,
        variant: "named",
        versionNo: 2,
      },
      {
        fileId: namedFile.id,
        requirementId: fallback.id,
        slug: `e2e-student-workrecords-endorsement-fallback-${runKey}`,
        uploadedById: adviser.id,
        variant: "named",
        versionNo: 3,
      },
    ]);

    return {
      companyName: STUDENT_WORK_RECORDS_COMPANY,
      credentials: account,
      moaRequirementSlug: MOA_REQUIREMENT_SLUG,
      placementSlug,
      runKey,
      student,
    };
  } finally {
    await db.close();
  }
};
