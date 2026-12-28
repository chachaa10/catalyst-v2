import { randomUUID } from "node:crypto";

import { createPrismaClient } from "@catalyst-v2/db";

import type { AuthRoleUser } from "./auth-roles.fixture";
import { seedAuthRolesFixture } from "./auth-roles.fixture";
import { guardE2eDatabase } from "./env";

export const PHASE6_ADVISER_PASSWORD = "Phase6WorkRecords1234!";

const tag = () => randomUUID().slice(0, 8);

export const seedPhase6AdviserFixture = async (
  databaseUrl: string,
  options: { readonly includeExternal?: boolean } = {}
) => {
  const url = guardE2eDatabase(databaseUrl);
  const suffix = tag();

  const studentUser: AuthRoleUser = {
    email: `phase6.student.${suffix}@catalyst.seed`,
    givenName: "Phase",
    home: "/student",
    name: "Phase Six Student",
    password: PHASE6_ADVISER_PASSWORD,
    role: "student",
    slug: `e2e-phase6-student-${suffix}`,
    surname: "Student",
  };

  const representativeUser: AuthRoleUser = {
    email: `phase6.rep.${suffix}@catalyst.seed`,
    givenName: "Phase",
    home: "/company-representative",
    name: "Phase Six Representative",
    password: PHASE6_ADVISER_PASSWORD,
    role: "company_representative",
    slug: `e2e-phase6-rep-${suffix}`,
    surname: "Representative",
  };

  const seeded = await seedAuthRolesFixture(url, [
    studentUser,
    representativeUser,
  ]);

  const student = seeded.users.find((user) => user.slug === studentUser.slug);

  const representative = seeded.users.find(
    (user) => user.slug === representativeUser.slug
  );

  if (student === undefined || representative === undefined) {
    throw new Error("Missing phase 6 adviser fixture users.");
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

    await db.studentProfile.upsert({
      where: { userId: student.id },
      create: { studentId: `P6${suffix.slice(0, 6)}`, userId: student.id },
      update: { studentId: `P6${suffix.slice(0, 6)}` },
    });

    const enrollment = await db.enrollment.create({
      data: {
        programId: program.id,
        sectionId: section.id,
        slug: `phase6-enrollment-${suffix}`,
        status: "enrolled",
        studentId: student.id,
        termId: term.id,
        yearLevel: 3,
      },
    });

    const company = await db.company.create({
      data: {
        address: "Manila",
        contactEmail: `hr.${suffix}@phase6.seed`,
        contactPhone: "02-8123-4567",
        employerUserId: representative.id,
        industry: "Technology",
        institutionId: institution.id,
        registeredName: `Phase 6 Host Company ${suffix}`,
        slug: `phase6-company-${suffix}`,
        source: "employer_registered",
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
        officialStartDate: new Date("2026-11-02T00:00:00.000Z"),
        pefThresholdHoursSnapshot: 10,
        positionTitle: "Work Records Intern",
        programId: program.id,
        requiredHoursSnapshot: 20,
        schedule: "Monday to Friday 8:00 AM to 5:00 PM",
        sectionId: section.id,
        slug: `phase6-placement-${suffix}`,
        source: "internal",
        status: "active",
        studentId: student.id,
        supervisorContact: "02-8123-4568",
        supervisorName: "Rosa Supervisor",
      },
    });

    if (options.includeExternal === true) {
      await db.placement.create({
        data: {
          adviserId: adviser.id,
          companyId: company.id,
          confirmedAt: new Date("2026-10-21T00:00:00.000Z"),
          officialStartDate: new Date("2026-11-02T00:00:00.000Z"),
          positionTitle: "Hidden External Position",
          programId: program.id,
          requiredHoursSnapshot: 20,
          sectionId: section.id,
          slug: `phase6-external-placement-${suffix}`,
          source: "external",
          status: "completed",
          studentId: student.id,
        },
      });
    }

    const requirement = await db.requirement.create({
      data: {
        allowedFileFormats: "pdf",
        createdById: adviser.id,
        instructions: "Submit the signed acceptance form.",
        isCurrent: true,
        isRequired: true,
        name: `Company Acceptance Form ${suffix}`,
        scopeProgramId: program.id,
        scopeSectionId: section.id,
        scopeTermId: term.id,
        scopeYearLevel: 3,
        slug: `phase6-requirement-${suffix}`,
        stage: "pre_deployment",
        submissionMode: "digital",
        versionNo: 1,
      },
    });

    const templateRequirement = await db.requirement.create({
      data: {
        allowedFileFormats: "pdf",
        createdById: adviser.id,
        instructions: "Use the named school endorsement template.",
        isCurrent: true,
        isRequired: false,
        name: `Endorsement Letter ${suffix}`,
        scopeProgramId: program.id,
        scopeSectionId: section.id,
        scopeTermId: term.id,
        scopeYearLevel: 3,
        slug: `endorsement-letter-${suffix}`,
        stage: "pre_deployment",
        submissionMode: "digital",
        versionNo: 1,
      },
    });

    const templateFile = await db.file.create({
      data: {
        mimeType: "application/pdf",
        originalFilename: "named-endorsement-letter.pdf",
        scanStatus: "clean",
        sizeBytes: 2048n,
        slug: `phase6-endorsement-file-${suffix}`,
        storageKey: `e2e/phase6/${suffix}/endorsement.pdf`,
        uploadedById: adviser.id,
      },
    });

    await db.requirementTemplate.create({
      data: {
        fileId: templateFile.id,
        requirementId: templateRequirement.id,
        slug: `phase6-endorsement-template-${suffix}`,
        uploadedById: adviser.id,
        variant: "named",
        versionNo: 1,
      },
    });

    const submittedProposal = await db.placementMoaProposal.create({
      data: {
        agreementReference: "PHASE6-MOA-REVISION",
        kind: "revision",
        placementId: placement.id,
        slug: `phase6-proposal-submitted-${suffix}`,
        status: "submitted",
        studentId: student.id,
        terms: "Proposed revision to the school MOA terms for adviser review.",
      },
    });

    const approvedProposal = await db.placementMoaProposal.create({
      data: {
        agreementReference: "PHASE6-MOA-APPROVED",
        kind: "company_terms",
        placementId: placement.id,
        reviewReason: "Terms accepted for notarization.",
        reviewedAt: new Date("2026-10-25T00:00:00.000Z"),
        reviewedById: adviser.id,
        slug: `phase6-proposal-approved-${suffix}`,
        status: "approved",
        studentId: student.id,
        terms: "Company-authored MOA terms accepted for notarization.",
      },
    });

    const overtimeFile = await db.file.create({
      data: {
        mimeType: "application/pdf",
        originalFilename: "signed-overtime-letter.pdf",
        scanStatus: "clean",
        sizeBytes: 2048n,
        slug: `phase6-overtime-file-${suffix}`,
        storageKey: `e2e/phase6/${suffix}/overtime.pdf`,
        uploadedById: student.id,
      },
    });

    await db.overtimeAuthorization.create({
      data: {
        conditions: "Approved by shift supervisor.",
        coveredFrom: new Date("2026-11-03T00:00:00.000Z"),
        documentId: overtimeFile.id,
        maxMinutes: 120,
        placementId: placement.id,
        slug: `phase6-overtime-${suffix}`,
        status: "pending",
        studentId: student.id,
        submittedAt: new Date("2026-11-05T00:00:00.000Z"),
      },
    });

    await db.timeRecord.create({
      data: {
        breakMinutes: 0,
        placementId: placement.id,
        renderedMinutes: 480,
        slug: `phase6-time-${suffix}`,
        status: "submitted",
        studentId: student.id,
        submittedAt: new Date("2026-11-10T10:00:00.000Z"),
        timeIn: new Date("2026-11-10T00:00:00.000Z"),
        timeOut: new Date("2026-11-10T08:00:00.000Z"),
        workDate: new Date("2026-11-10T00:00:00.000Z"),
      },
    });

    const firstReport = await db.weeklyReport.create({
      data: {
        placementId: placement.id,
        slug: `phase6-war-${suffix}-1`,
        status: "submitted",
        studentId: student.id,
        submittedAt: new Date("2026-11-08T01:00:00.000Z"),
        summary: "First week report.",
        weekEndDate: new Date("2026-11-07T00:00:00.000Z"),
        weekStartDate: new Date("2026-11-01T00:00:00.000Z"),
      },
    });

    const secondReport = await db.weeklyReport.create({
      data: {
        placementId: placement.id,
        slug: `phase6-war-${suffix}-2`,
        status: "submitted",
        studentId: student.id,
        submittedAt: new Date("2026-11-15T01:00:00.000Z"),
        summary: "Second week report.",
        weekEndDate: new Date("2026-11-14T00:00:00.000Z"),
        weekStartDate: new Date("2026-11-08T00:00:00.000Z"),
      },
    });

    return {
      adviser: {
        email: "e2e.adviser@catalyst.seed",
        password: "E2eAdviser1234!",
      },
      approvedProposalSlug: approvedProposal.slug,
      companyName: company.registeredName,
      firstReportSlug: firstReport.slug,
      placementSlug: placement.slug,
      requirementSlug: requirement.slug,
      secondReportSlug: secondReport.slug,
      studentEmail: studentUser.email,
      studentName: student.displayName,
      submittedProposalSlug: submittedProposal.slug,
      representative: {
        email: representativeUser.email,
        password: representativeUser.password,
      },
      timeRecordSlug: `phase6-time-${suffix}`,
      overtimeSlug: `phase6-overtime-${suffix}`,
    };
  } finally {
    await db.$disconnect();
  }
};
