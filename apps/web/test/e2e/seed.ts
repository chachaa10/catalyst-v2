/**
 * The smallest data set that fills every admin screen family: one admin, one
 * active term, one BSCS section, one OJT course, one company, one placement,
 * and one data request.
 *
 * The development database is never touched. The guard in env.ts stops a run
 * against any other database name.
 */
import { mkdirSync, writeFileSync } from "node:fs";

import { createPrismaClient } from "@catalyst-v2/db";

import type { DocumentType } from "../../../../packages/db/prisma/generated/enums";
import {
  DEFAULT_PASSWORD,
  hashPassword,
} from "../../../../packages/db/prisma/seed/password";
import { addDays, newId } from "../../../../packages/db/prisma/seed/utils";
import {
  adminCredentials,
  artifactsDir,
  e2eDatabaseName,
  e2eDatabaseUrl,
  fixturesPath,
  guardE2eDatabase,
} from "./env";

const connectionString = guardE2eDatabase(e2eDatabaseUrl());
const db = createPrismaClient({ DATABASE_URL: connectionString });
const now = new Date();

const student = {
  email: "e2e.student@lcc.edu.ph",
  firstName: "Maria Clara",
  lastName: "Santos",
  name: "Maria Clara Santos",
  studentId: "20260001",
};

const company = {
  address: "12F One Cyber Tower, Quezon City",
  contactEmail: "e2e.employer@northwindsystems.test",
  contactName: "Roberto Cruz",
  industry: "Information technology",
  name: "Northwind Systems Inc.",
};

const termName = `AY ${now.getUTCFullYear()}-${now.getUTCFullYear() + 1} First Semester`;
const termCode = `${now.getUTCFullYear()}-${now.getUTCFullYear() + 1}-1`;

const seed = async (): Promise<void> => {
  const ids = {
    admin: newId(),
    adviser: newId(),
    auditor: newId(),
    case: newId(),
    company: newId(),
    course: newId(),
    document: newId(),
    employer: newId(),
    enrollment: newId(),
    institution: newId(),
    membership: newId(),
    placement: newId(),
    posting: newId(),
    profile: newId(),
    program: newId(),
    request: newId(),
    section: newId(),
    sectionCourse: newId(),
    application: newId(),
    studentUser: newId(),
    term: newId(),
    ana: newId(),
    anaProfile: newId(),
    anaEnrollment: newId(),
    anaApplication: newId(),
    anaClearance: newId(),
    anaClearanceSubmission: newId(),
    anaAcceptance: newId(),
    anaMoa: newId(),
    anaLetters: newId(),
    jose: newId(),
    joseProfile: newId(),
    joseEnrollment: newId(),
    joseApplication: newId(),
    joseResume: newId(),
    lito: newId(),
    litoProfile: newId(),
    litoEnrollment: newId(),
    litoApplication: newId(),
    litoResume: newId(),
    litoPlacement: newId(),
    marco: newId(),
    marcoProfile: newId(),
    marcoEnrollment: newId(),
    marcoApplication: newId(),
    marcoResume: newId(),
    warDraftReport: newId(),
    warDraft: newId(),
    warDraftDay: newId(),
    warSignedReport: newId(),
    warSignedDocument: newId(),
    warSignedSubmission: newId(),
    warRecordedReport: newId(),
    warRecordedDocument: newId(),
    warRecordedSubmission: newId(),
    narrativeDocument: newId(),
    narrativeSubmission: newId(),
    rico: newId(),
    ricoProfile: newId(),
    ricoEnrollment: newId(),
    ricoApplication: newId(),
    ricoResume: newId(),
    ricoPlacement: newId(),
    ricoWarReport: newId(),
    ricoWarDocument: newId(),
    ricoWarSubmission: newId(),
    ricoNarrativeDocument: newId(),
    ricoNarrativeSubmission: newId(),
    pefTemplate: newId(),
    pefTemplateDocument: newId(),
    acceptanceTemplate: newId(),
    acceptanceTemplateDocument: newId(),
    moaTemplate: newId(),
    moaTemplateDocument: newId(),
    scrTemplate: newId(),
    scrTemplateDocument: newId(),
    omar: newId(),
    omarProfile: newId(),
    omarEnrollment: newId(),
    perla: newId(),
    perlaProfile: newId(),
    perlaEnrollment: newId(),
    perlaApplication: newId(),
    perlaResume: newId(),
    adviser2: newId(),
    notice: newId(),
    reviewRequest: newId(),
    reviewSubmission: newId(),
    reviewEvidence: newId(),
    secondProgram: newId(),
    secondCompany: newId(),
    secondEmployer: newId(),
    secondMembership: newId(),
    unjoinedEmployer: newId(),
    nina: newId(),
    ninaProfile: newId(),
    ninaEnrollment: newId(),
    ninaResume: newId(),
    ninaEndorsement: newId(),
    ninaApplyPosting: newId(),
    ninaOfferPosting: newId(),
    ninaOfferApplication: newId(),
    ninaOffer: newId(),
    noa: newId(),
    noaProfile: newId(),
    noaOfferApplication: newId(),
    noaOffer: newId(),
    noaResume: newId(),
    noaEndorsement: newId(),
    // Issue 41: one adviser cannot sign in and still names live work.
    recoveryUser: newId(),
    recoverySection: newId(),
    recoverySectionCourse: newId(),
    recoveryStudent: newId(),
    recoveryProfile: newId(),
    recoveryEnrollment: newId(),
    recoveryResume: newId(),
    recoveryApplication: newId(),
    recoveryPlacement: newId(),
    bea: newId(),
    beaProfile: newId(),
    beaEnrollment: newId(),
    beaApplication: newId(),
    beaResume: newId(),
    beaPlacement: newId(),
    beaNarrativeDocument: newId(),
    beaNarrativeReturnedDocument: newId(),
    beaNarrativeReturnedSubmission: newId(),
    beaNarrativeSubmission: newId(),
    cleo: newId(),
    cleoProfile: newId(),
    cleoEnrollment: newId(),
    cleoApplication: newId(),
    cleoResume: newId(),
    cleoPlacement: newId(),
    cleoWarReport: newId(),
    cleoWarDocument: newId(),
    cleoWarSubmission: newId(),
  };

  const passwordHash = await hashPassword(DEFAULT_PASSWORD);

  await db.user.createMany({
    data: [
      {
        email: adminCredentials.email,
        emailVerified: true,
        id: ids.admin,
        name: "E2E Administrator",
        state: "active",
      },
      {
        email: "e2e.adviser@lcc.edu.ph",
        emailVerified: true,
        id: ids.adviser,
        name: "Elena Ramos",
        state: "active",
      },
      {
        email: "e2e.auditor@lcc.edu.ph",
        emailVerified: true,
        id: ids.auditor,
        name: "Carmen Aquino",
        state: "active",
      },
      {
        email: student.email,
        emailVerified: true,
        id: ids.studentUser,
        name: student.name,
        state: "active",
        username: student.studentId,
      },
      {
        email: company.contactEmail,
        emailVerified: true,
        id: ids.employer,
        name: company.contactName,
        state: "active",
      },
    ],
  });

  await db.account.createMany({
    data: [
      ids.admin,
      ids.adviser,
      ids.auditor,
      ids.studentUser,
      ids.employer,
    ].map((id) => ({
      accountId: id,
      id: newId(),
      password: passwordHash,
      providerId: "credential",
      userId: id,
    })),
  });

  await db.institution.create({
    data: {
      id: ids.institution,
      name: "La Concepcion College",
      timeZone: "Asia/Manila",
    },
  });

  await db.program.create({
    data: {
      code: "bscs",
      id: ids.program,
      institutionId: ids.institution,
      name: "BS Computer Science",
      ojtStartYear: 4,
      ojtTargetMinutes: 600,
    },
  });

  // A second program holds no posting. It proves the empty posting state.
  await db.program.create({
    data: {
      code: "bsis",
      id: ids.secondProgram,
      institutionId: ids.institution,
      name: "BS Information Systems",
      ojtStartYear: 4,
      ojtTargetMinutes: 600,
    },
  });

  await db.practicumCourse.create({
    data: {
      code: "OJT",
      defaultHours: 300,
      id: ids.course,
      name: "On-the-Job Training",
      programId: ids.program,
    },
  });

  await db.term.create({
    data: {
      code: termCode,
      endsAt: addDays(now, 45),
      id: ids.term,
      institutionId: ids.institution,
      name: termName,
      startsAt: addDays(now, -90),
      state: "active",
    },
  });

  await db.section.create({
    data: {
      code: "BSCS4A",
      id: ids.section,
      programId: ids.program,
      termId: ids.term,
      yearLevel: 4,
    },
  });

  await db.sectionCourse.create({
    data: {
      adviserId: ids.adviser,
      id: ids.sectionCourse,
      practicumCourseId: ids.course,
      sectionId: ids.section,
    },
  });

  await db.userRoleAssignment.createMany({
    data: [
      {
        grantedBy: ids.admin,
        id: newId(),
        role: "ADMIN",
        scopeId: null,
        scopeType: "GLOBAL",
        userId: ids.admin,
      },
      {
        grantedBy: ids.admin,
        id: newId(),
        role: "ADVISER",
        scopeId: ids.section,
        scopeType: "SECTION",
        userId: ids.adviser,
      },
      {
        grantedBy: ids.admin,
        id: newId(),
        role: "AUDITOR",
        scopeId: null,
        scopeType: "INSTITUTION",
        userId: ids.auditor,
      },
      {
        grantedBy: ids.admin,
        id: newId(),
        role: "STUDENT",
        scopeId: ids.program,
        scopeType: "PROGRAM",
        userId: ids.studentUser,
      },
      {
        grantedBy: ids.admin,
        id: newId(),
        role: "EMPLOYER",
        scopeId: ids.company,
        scopeType: "COMPANY",
        userId: ids.employer,
      },
    ],
  });

  await db.studentProfile.create({
    data: {
      email: student.email,
      firstName: student.firstName,
      id: ids.profile,
      lastName: student.lastName,
      middleName: "Dela Rosa",
      programId: ids.program,
      studentId: student.studentId,
      userId: ids.studentUser,
      yearLevel: 4,
    },
  });

  await db.courseEnrollment.create({
    data: {
      id: ids.enrollment,
      profileId: ids.profile,
      sectionCourseId: ids.sectionCourse,
      status: "active",
      termId: ids.term,
    },
  });

  await db.company.create({
    data: {
      address: company.address,
      approvedAt: addDays(now, -100),
      approvedById: ids.admin,
      contactEmail: company.contactEmail,
      contactName: company.contactName,
      contactPhone: "+63 2 8555 0101",
      createdById: ids.admin,
      description:
        "Northwind Systems builds business software for logistics and retail teams.",
      slug: "northwind-systems-inc",
      id: ids.company,
      industry: company.industry,
      name: company.name,
      status: "approved",
      website: "https://northwindsystems.test",
    },
  });

  await db.companyMembership.create({
    data: {
      companyId: ids.company,
      decidedAt: addDays(now, -108),
      decidedById: ids.admin,
      id: ids.membership,
      requestedAt: addDays(now, -110),
      status: "active",
      userId: ids.employer,
    },
  });

  // A second company holds the issue 35 postings, so the first company queue
  // stays the same for the employer journey.
  await db.company.create({
    data: {
      address: "8F Horizon Tower, Makati City",
      approvedAt: addDays(now, -90),
      approvedById: ids.admin,
      contactEmail: "e2e.employer2@horizonlabs.test",
      contactName: "Bea Navarro",
      createdById: ids.admin,
      description:
        "Horizon Labs builds analytics and quality tools for retail teams.",
      id: ids.secondCompany,
      industry: "Information technology",
      name: "Horizon Labs",
      slug: "horizon-labs",
      status: "approved",
      website: "https://horizonlabs.test",
    },
  });

  await db.verificationCase.create({
    data: {
      companyId: ids.company,
      id: ids.case,
      programId: ids.program,
      status: "submitted",
      submittedAt: addDays(now, -20),
      termId: ids.term,
    },
  });

  await db.document.create({
    data: {
      declaredType: "application/pdf",
      detectedType: "application/pdf",
      fileName: "resume.pdf",
      id: ids.document,
      ownerId: ids.studentUser,
      ownerType: "user",
      scanResult: "No threats found.",
      scanStatus: "ready",
      sizeBytes: 120_000,
      storageKey: "e2e/students/20260001/resume.pdf",
      type: "resume",
      uploadedById: ids.studentUser,
    },
  });

  await db.posting.create({
    data: {
      applicationDeadline: addDays(now, 20),
      companyId: ids.company,
      createdById: ids.employer,
      description:
        "Support the internal IT team with device setup, tickets, and user guides.",
      endsAt: addDays(now, 60),
      id: ids.posting,
      location: "Quezon City",
      programId: ids.program,
      publishedAt: addDays(now, -80),
      slots: 3,
      startsAt: addDays(now, -60),
      status: "published",
      termId: ids.term,
      slug: "it-support-intern",
      title: "IT Support Intern",
      workMode: "onsite",
    },
  });

  await db.application.create({
    data: {
      consentAt: addDays(now, -80),
      decidedAt: addDays(now, -70),
      id: ids.application,
      postingId: ids.posting,
      profileId: ids.profile,
      resumeDocumentId: ids.document,
      status: "accepted",
      submittedAt: addDays(now, -80),
    },
  });

  await db.placement.create({
    data: {
      adviserId: ids.adviser,
      applicationId: ids.application,
      companyId: ids.company,
      companyName: company.name,
      courseHours: 300,
      endsAt: addDays(now, 30),
      id: ids.placement,
      profileId: ids.profile,
      programId: ids.program,
      sectionCourseCode: "BSCS4A",
      sectionCourseId: ids.sectionCourse,
      startsAt: addDays(now, -60),
      status: "active",
      studentName: student.name,
      supervisorName: "Rafael Dizon",
      termId: ids.term,
    },
  });

  // Role journey fixtures. Each student holds one concern, so a test that
  // changes state cannot disturb another test.
  const extraUsers = [
    { email: "e2e.ana@lcc.edu.ph", id: ids.ana, name: "Ana Liza Reyes" },
    { email: "e2e.lito@lcc.edu.ph", id: ids.lito, name: "Lito Mendoza" },
    { email: "e2e.marco@lcc.edu.ph", id: ids.marco, name: "Marco Diaz" },
    { email: "e2e.jose@lcc.edu.ph", id: ids.jose, name: "Jose Ramos" },
    { email: "e2e.rico@lcc.edu.ph", id: ids.rico, name: "Rico Bautista" },
    { email: "e2e.omar@lcc.edu.ph", id: ids.omar, name: "Omar Flores" },
    // Perla holds an accepted offer and no folder, so the decision journey
    // sends, returns, and clears a folder without touching another student.
    { email: "e2e.perla@lcc.edu.ph", id: ids.perla, name: "Perla Ocampo" },
    // Bea holds the finish-OJT journey. She keeps no recorded week, so the PEF
    // stays closed, and her first report came back with a reason.
    { email: "e2e.bea@lcc.edu.ph", id: ids.bea, name: "Bea Navarro" },
    // Cleo holds the send journey. Her recorded week reaches the target, and
    // she holds no report yet, so the send is open.
    { email: "e2e.cleo@lcc.edu.ph", id: ids.cleo, name: "Cleo Marquez" },
    {
      email: "e2e.mark@lcc.edu.ph",
      id: ids.adviser2,
      name: "Mark Villanueva",
    },
  ];
  await db.user.createMany({
    data: extraUsers.map((row) => ({
      email: row.email,
      emailVerified: true,
      id: row.id,
      name: row.name,
      state: "active",
    })),
  });
  await db.account.createMany({
    data: extraUsers.map((row) => ({
      accountId: row.id,
      id: newId(),
      password: passwordHash,
      providerId: "credential",
      userId: row.id,
    })),
  });
  await db.userRoleAssignment.createMany({
    data: [
      ids.ana,
      ids.lito,
      ids.marco,
      ids.jose,
      ids.rico,
      ids.omar,
      ids.perla,
      ids.bea,
      ids.cleo,
    ].map((id) => ({
      grantedBy: ids.admin,
      id: newId(),
      role: "STUDENT",
      scopeId: ids.program,
      scopeType: "PROGRAM",
      userId: id,
    })),
  });
  await db.userRoleAssignment.create({
    data: {
      grantedBy: ids.admin,
      id: newId(),
      role: "ADVISER",
      scopeId: ids.section,
      scopeType: "SECTION",
      userId: ids.adviser2,
    },
  });

  // The second employer owns the issue 35 company and its postings.
  await db.user.create({
    data: {
      email: "e2e.employer2@horizonlabs.test",
      emailVerified: true,
      id: ids.secondEmployer,
      name: "Bea Navarro",
      state: "active",
    },
  });
  await db.account.create({
    data: {
      accountId: ids.secondEmployer,
      id: newId(),
      password: passwordHash,
      providerId: "credential",
      userId: ids.secondEmployer,
    },
  });
  await db.userRoleAssignment.create({
    data: {
      grantedBy: ids.admin,
      id: newId(),
      role: "EMPLOYER",
      scopeId: ids.secondCompany,
      scopeType: "COMPANY",
      userId: ids.secondEmployer,
    },
  });
  await db.companyMembership.create({
    data: {
      companyId: ids.secondCompany,
      decidedAt: addDays(now, -88),
      decidedById: ids.admin,
      id: ids.secondMembership,
      requestedAt: addDays(now, -90),
      status: "active",
      userId: ids.secondEmployer,
    },
  });

  // One employer account holds no company record yet. The add-or-join journey
  // starts here, so a company that the school holds has a screen to land on.
  await db.user.create({
    data: {
      email: "e2e.unjoined@redwoodtrading.test",
      emailVerified: true,
      id: ids.unjoinedEmployer,
      name: "Liza Mendoza",
      state: "active",
    },
  });
  await db.account.create({
    data: {
      accountId: ids.unjoinedEmployer,
      id: newId(),
      password: passwordHash,
      providerId: "credential",
      userId: ids.unjoinedEmployer,
    },
  });
  await db.userRoleAssignment.create({
    data: {
      grantedBy: ids.admin,
      id: newId(),
      role: "EMPLOYER",
      scopeId: null,
      scopeType: "COMPANY",
      userId: ids.unjoinedEmployer,
    },
  });

  // Nina holds one open offer and no application to the apply posting. Noa
  // studies in the program that holds no posting.
  await db.user.createMany({
    data: [
      {
        email: "e2e.nina@lcc.edu.ph",
        emailVerified: true,
        id: ids.nina,
        name: "Nina Torres",
        state: "active",
      },
      {
        email: "e2e.noa@lcc.edu.ph",
        emailVerified: true,
        id: ids.noa,
        name: "Noa Lim",
        state: "active",
      },
    ],
  });
  await db.account.createMany({
    data: [ids.nina, ids.noa].map((id) => ({
      accountId: id,
      id: newId(),
      password: passwordHash,
      providerId: "credential",
      userId: id,
    })),
  });
  await db.userRoleAssignment.createMany({
    data: [
      {
        grantedBy: ids.admin,
        id: newId(),
        role: "STUDENT",
        scopeId: ids.program,
        scopeType: "PROGRAM",
        userId: ids.nina,
      },
      {
        grantedBy: ids.admin,
        id: newId(),
        role: "STUDENT",
        scopeId: ids.secondProgram,
        scopeType: "PROGRAM",
        userId: ids.noa,
      },
    ],
  });
  await db.studentProfile.createMany({
    data: [
      {
        email: "e2e.nina@lcc.edu.ph",
        firstName: "Nina",
        id: ids.ninaProfile,
        lastName: "Torres",
        programId: ids.program,
        studentId: "20260009",
        userId: ids.nina,
        yearLevel: 4,
      },
      {
        email: "e2e.noa@lcc.edu.ph",
        firstName: "Noa",
        id: ids.noaProfile,
        lastName: "Lim",
        programId: ids.secondProgram,
        studentId: "20260010",
        userId: ids.noa,
        yearLevel: 4,
      },
    ],
  });
  await db.courseEnrollment.create({
    data: {
      id: ids.ninaEnrollment,
      profileId: ids.ninaProfile,
      sectionCourseId: ids.sectionCourse,
      status: "active",
      termId: ids.term,
    },
  });
  await db.studentProfile.createMany({
    data: [
      {
        email: "e2e.ana@lcc.edu.ph",
        firstName: "Ana Liza",
        id: ids.anaProfile,
        lastName: "Reyes",
        studentId: "20260002",
        userId: ids.ana,
        yearLevel: 4,
      },
      {
        email: "e2e.lito@lcc.edu.ph",
        firstName: "Lito",
        id: ids.litoProfile,
        lastName: "Mendoza",
        studentId: "20260003",
        userId: ids.lito,
        yearLevel: 4,
      },
      {
        email: "e2e.marco@lcc.edu.ph",
        firstName: "Marco",
        id: ids.marcoProfile,
        lastName: "Diaz",
        studentId: "20260004",
        userId: ids.marco,
        yearLevel: 4,
      },
      {
        email: "e2e.jose@lcc.edu.ph",
        firstName: "Jose",
        id: ids.joseProfile,
        lastName: "Ramos",
        studentId: "20260005",
        userId: ids.jose,
        yearLevel: 4,
      },
      {
        email: "e2e.rico@lcc.edu.ph",
        firstName: "Rico",
        id: ids.ricoProfile,
        lastName: "Bautista",
        studentId: "20260006",
        userId: ids.rico,
        yearLevel: 4,
      },
      {
        email: "e2e.omar@lcc.edu.ph",
        firstName: "Omar",
        id: ids.omarProfile,
        lastName: "Flores",
        studentId: "20260007",
        userId: ids.omar,
        yearLevel: 4,
      },
      {
        email: "e2e.perla@lcc.edu.ph",
        firstName: "Perla",
        id: ids.perlaProfile,
        lastName: "Ocampo",
        studentId: "20260011",
        userId: ids.perla,
        yearLevel: 4,
      },
      {
        email: "e2e.bea@lcc.edu.ph",
        firstName: "Bea",
        id: ids.beaProfile,
        lastName: "Navarro",
        studentId: "20260012",
        userId: ids.bea,
        yearLevel: 4,
      },
      {
        email: "e2e.cleo@lcc.edu.ph",
        firstName: "Cleo",
        id: ids.cleoProfile,
        lastName: "Marquez",
        studentId: "20260013",
        userId: ids.cleo,
        yearLevel: 4,
      },
    ].map((row) => ({ ...row, programId: ids.program })),
  });
  await db.courseEnrollment.createMany({
    data: [
      { id: ids.anaEnrollment, profileId: ids.anaProfile },
      { id: ids.litoEnrollment, profileId: ids.litoProfile },
      { id: ids.marcoEnrollment, profileId: ids.marcoProfile },
      { id: ids.joseEnrollment, profileId: ids.joseProfile },
      { id: ids.ricoEnrollment, profileId: ids.ricoProfile },
      { id: ids.omarEnrollment, profileId: ids.omarProfile },
      { id: ids.perlaEnrollment, profileId: ids.perlaProfile },
      { id: ids.beaEnrollment, profileId: ids.beaProfile },
      { id: ids.cleoEnrollment, profileId: ids.cleoProfile },
    ].map((row) => ({
      id: row.id,
      profileId: row.profileId,
      sectionCourseId: ids.sectionCourse,
      status: "active" as const,
      termId: ids.term,
    })),
  });

  const readyFile = (
    ownerId: string,
    type: DocumentType,
    fileName: string
  ) => ({
    declaredType: "application/pdf",
    detectedType: "application/pdf",
    fileName,
    ownerId,
    ownerType: "student_profile",
    scanResult: "No threats found.",
    scanStatus: "ready" as const,
    sizeBytes: 90_000,
    storageKey: `files/2026/11/${newId()}`,
    type,
    uploadedById: ids.admin,
  });
  await db.document.createMany({
    data: [
      {
        ...readyFile(ids.anaProfile, "company_acceptance", "acceptance.pdf"),
        id: ids.anaAcceptance,
      },
      { ...readyFile(ids.anaProfile, "moa", "moa.pdf"), id: ids.anaMoa },
      {
        ...readyFile(
          ids.anaProfile,
          "statement_of_co_responsibility",
          "scr.pdf"
        ),
        id: ids.anaLetters,
      },
      {
        ...readyFile(ids.marcoProfile, "resume", "marco-resume.pdf"),
        id: ids.marcoResume,
      },
      {
        ...readyFile(ids.joseProfile, "resume", "jose-resume.pdf"),
        id: ids.joseResume,
      },
      {
        ...readyFile(ids.litoProfile, "resume", "lito-resume.pdf"),
        id: ids.litoResume,
      },
      {
        ...readyFile(ids.ricoProfile, "resume", "rico-resume.pdf"),
        id: ids.ricoResume,
      },
      {
        ...readyFile(ids.perlaProfile, "resume", "perla-resume.pdf"),
        id: ids.perlaResume,
      },
      {
        ...readyFile(ids.beaProfile, "resume", "bea-resume.pdf"),
        id: ids.beaResume,
      },
      {
        ...readyFile(ids.cleoProfile, "resume", "cleo-resume.pdf"),
        id: ids.cleoResume,
      },
      {
        declaredType: "application/pdf",
        detectedType: "application/pdf",
        fileName: "rico-week.pdf",
        id: ids.ricoWarDocument,
        ownerId: ids.ricoPlacement,
        ownerType: "placement",
        scanResult: "No threats found.",
        scanStatus: "ready",
        sizeBytes: 120_000,
        storageKey: `files/2026/11/${newId()}`,
        type: "weekly_report",
        uploadedById: ids.rico,
      },
      {
        declaredType: "application/pdf",
        detectedType: "application/pdf",
        fileName: "rico-narrative.pdf",
        id: ids.ricoNarrativeDocument,
        ownerId: ids.ricoPlacement,
        ownerType: "placement",
        scanResult: "No threats found.",
        scanStatus: "ready",
        sizeBytes: 200_000,
        storageKey: `files/2026/11/${newId()}`,
        type: "narrative_report",
        uploadedById: ids.rico,
      },
      {
        ...readyFile(ids.ninaProfile, "resume", "nina-resume.pdf"),
        id: ids.ninaResume,
      },
      {
        ...readyFile(
          ids.ninaProfile,
          "endorsement_letter",
          "nina-endorsement.pdf"
        ),
        id: ids.ninaEndorsement,
      },
      {
        ...readyFile(ids.noaProfile, "resume", "noa-resume.pdf"),
        id: ids.noaResume,
      },
      {
        ...readyFile(
          ids.noaProfile,
          "endorsement_letter",
          "noa-endorsement.pdf"
        ),
        id: ids.noaEndorsement,
      },
    ],
  });

  await db.posting.createMany({
    data: [
      {
        applicationDeadline: addDays(now, 24),
        companyId: ids.secondCompany,
        createdById: ids.secondEmployer,
        description:
          "Clean the sales data and build the weekly dashboard for the buying team.",
        endsAt: addDays(now, 80),
        id: ids.ninaApplyPosting,
        location: "Makati City",
        programId: ids.program,
        publishedAt: addDays(now, -3),
        slots: 2,
        startsAt: addDays(now, 30),
        status: "published",
        termId: ids.term,
        slug: "data-analyst-intern",
        title: "Data Analyst Intern",
        workMode: "hybrid",
      },
      {
        applicationDeadline: addDays(now, 25),
        companyId: ids.secondCompany,
        createdById: ids.secondEmployer,
        description:
          "Check the release builds and write the test notes for each change.",
        endsAt: addDays(now, 85),
        id: ids.ninaOfferPosting,
        location: "Pasig City",
        programId: ids.program,
        publishedAt: addDays(now, -5),
        slots: 1,
        startsAt: addDays(now, 32),
        status: "published",
        termId: ids.term,
        slug: "qa-tester-intern",
        title: "QA Tester Intern",
        workMode: "onsite",
      },
    ],
  });

  // Nina holds one open offer. The student file answers this offer.
  await db.application.create({
    data: {
      consentAt: addDays(now, -5),
      endorsementDocumentId: ids.ninaEndorsement,
      id: ids.ninaOfferApplication,
      nextStepAt: addDays(now, 5),
      nextStepNote: "Answer the offer",
      postingId: ids.ninaOfferPosting,
      profileId: ids.ninaProfile,
      resumeDocumentId: ids.ninaResume,
      status: "offered",
      submittedAt: addDays(now, -5),
    },
  });
  await db.offer.create({
    data: {
      applicationId: ids.ninaOfferApplication,
      createdById: ids.secondEmployer,
      id: ids.ninaOffer,
      responseDeadline: addDays(now, 5),
      status: "open",
    },
  });
  await db.application.create({
    data: {
      consentAt: addDays(now, -6),
      endorsementDocumentId: ids.noaEndorsement,
      id: ids.noaOfferApplication,
      nextStepAt: addDays(now, 6),
      nextStepNote: "Answer the offer",
      postingId: ids.ninaOfferPosting,
      profileId: ids.noaProfile,
      resumeDocumentId: ids.noaResume,
      status: "offered",
      submittedAt: addDays(now, -6),
    },
  });
  await db.offer.create({
    data: {
      applicationId: ids.noaOfferApplication,
      createdById: ids.secondEmployer,
      id: ids.noaOffer,
      responseDeadline: addDays(now, 6),
      status: "open",
    },
  });

  const accepted = (
    id: string,
    profileId: string,
    resumeDocumentId: string
  ) => ({
    consentAt: addDays(now, -40),
    decidedAt: addDays(now, -30),
    id,
    postingId: ids.posting,
    profileId,
    resumeDocumentId,
    status: "accepted" as const,
    submittedAt: addDays(now, -40),
  });
  await db.application.createMany({
    data: [
      accepted(ids.anaApplication, ids.anaProfile, ids.anaAcceptance),
      accepted(ids.joseApplication, ids.joseProfile, ids.joseResume),
      accepted(ids.litoApplication, ids.litoProfile, ids.litoResume),
      accepted(ids.ricoApplication, ids.ricoProfile, ids.ricoResume),
      accepted(ids.perlaApplication, ids.perlaProfile, ids.perlaResume),
      accepted(ids.beaApplication, ids.beaProfile, ids.beaResume),
      accepted(ids.cleoApplication, ids.cleoProfile, ids.cleoResume),
      {
        consentAt: addDays(now, -6),
        id: ids.marcoApplication,
        postingId: ids.posting,
        profileId: ids.marcoProfile,
        resumeDocumentId: ids.marcoResume,
        status: "under_review" as const,
        submittedAt: addDays(now, -6),
      },
    ],
  });

  // Ana holds a complete folder that waits for the adviser decision.
  await db.placementClearance.create({
    data: {
      adviserId: ids.adviser,
      applicationId: ids.anaApplication,
      companyId: ids.company,
      enrollmentId: ids.anaEnrollment,
      id: ids.anaClearance,
      status: "pending",
    },
  });
  await db.clearanceSubmission.create({
    data: {
      clearanceId: ids.anaClearance,
      decision: "in_review",
      id: ids.anaClearanceSubmission,
      revision: 1,
      submittedAt: addDays(now, -5),
      submittedById: ids.ana,
    },
  });
  await db.clearanceEvidence.createMany({
    data: [
      {
        documentId: ids.anaAcceptance,
        kind: "company_acceptance" as const,
        submissionId: ids.anaClearanceSubmission,
      },
      {
        documentId: ids.anaMoa,
        kind: "memorandum_of_agreement" as const,
        submissionId: ids.anaClearanceSubmission,
      },
      {
        documentId: ids.anaLetters,
        kind: "statement_of_co_responsibility" as const,
        submissionId: ids.anaClearanceSubmission,
      },
    ],
  });

  // Lito holds a second live placement. The Admin ends or moves this one.
  await db.placement.create({
    data: {
      adviserId: ids.adviser,
      applicationId: ids.litoApplication,
      companyId: ids.company,
      companyName: company.name,
      courseHours: 300,
      endsAt: addDays(now, 28),
      id: ids.litoPlacement,
      profileId: ids.litoProfile,
      programId: ids.program,
      sectionCourseCode: "BSCS4A",
      sectionCourseId: ids.sectionCourse,
      startsAt: addDays(now, -32),
      status: "active",
      studentName: "Lito Mendoza",
      supervisorName: "Rafael Dizon",
      termId: ids.term,
    },
  });

  // Maria holds three weeks: one draft, one signed and waiting, and one
  // recorded at the program target. The recorded week opens the PEF gate.
  const weekStart = (weeksAgo: number) => addDays(now, -7 * weeksAgo - 1);
  const draftWeek = weekStart(1);
  const signedWeek = weekStart(2);
  const recordedWeek = weekStart(3);
  await db.weeklyAccomplishmentReport.createMany({
    data: [
      {
        id: ids.warDraftReport,
        placementId: ids.placement,
        weekEnd: addDays(draftWeek, 6),
        weekNumber: 1,
        weekStart: draftWeek,
      },
      {
        id: ids.warSignedReport,
        placementId: ids.placement,
        weekEnd: addDays(signedWeek, 6),
        weekNumber: 2,
        weekStart: signedWeek,
      },
      {
        id: ids.warRecordedReport,
        placementId: ids.placement,
        weekEnd: addDays(recordedWeek, 6),
        weekNumber: 3,
        weekStart: recordedWeek,
      },
    ],
  });
  await db.warDraft.create({
    data: {
      department: "Information technology",
      reportId: ids.warDraftReport,
      supervisorContact: "+63 2 8555 0101",
      supervisorName: "Rafael Dizon",
    },
  });
  await db.warDraftDay.create({
    data: {
      accomplishments: "Set up the work laptop and the account access.",
      draftId: ids.warDraftReport,
      id: ids.warDraftDay,
      netMinutes: 240,
      workDate: draftWeek,
    },
  });
  await db.document.createMany({
    data: [
      {
        declaredType: "application/pdf",
        detectedType: "application/pdf",
        fileName: "signed-week.pdf",
        id: ids.warSignedDocument,
        ownerId: ids.placement,
        ownerType: "placement",
        scanResult: "No threats found.",
        scanStatus: "ready",
        sizeBytes: 120_000,
        storageKey: `files/2026/11/${newId()}`,
        type: "weekly_report",
        uploadedById: ids.studentUser,
      },
      {
        declaredType: "application/pdf",
        detectedType: "application/pdf",
        fileName: "recorded-week.pdf",
        id: ids.warRecordedDocument,
        ownerId: ids.placement,
        ownerType: "placement",
        scanResult: "No threats found.",
        scanStatus: "ready",
        sizeBytes: 120_000,
        storageKey: `files/2026/11/${newId()}`,
        type: "weekly_report",
        uploadedById: ids.studentUser,
      },
      {
        declaredType: "application/pdf",
        detectedType: "application/pdf",
        fileName: "narrative.pdf",
        id: ids.narrativeDocument,
        ownerId: ids.placement,
        ownerType: "placement",
        scanResult: "No threats found.",
        scanStatus: "ready",
        sizeBytes: 200_000,
        storageKey: `files/2026/11/${newId()}`,
        type: "narrative_report",
        uploadedById: ids.studentUser,
      },
      {
        declaredType: "application/pdf",
        detectedType: "application/pdf",
        fileName: "registration.pdf",
        id: ids.reviewEvidence,
        ownerId: ids.company,
        ownerType: "company",
        scanResult: "No threats found.",
        scanStatus: "ready",
        sizeBytes: 80_000,
        storageKey: `files/2026/11/${newId()}`,
        type: "registration",
        uploadedById: ids.employer,
      },
    ],
  });
  await db.warSubmission.createMany({
    data: [
      {
        contentSha256: "a".repeat(64),
        documentId: ids.warSignedDocument,
        id: ids.warSignedSubmission,
        placementId: ids.placement,
        reportId: ids.warSignedReport,
        revision: 1,
        status: "in_review",
        submittedAt: addDays(now, -13),
        submittedById: ids.studentUser,
      },
      {
        contentSha256: "b".repeat(64),
        decidedAt: addDays(now, -20),
        decidedById: ids.adviser,
        documentId: ids.warRecordedDocument,
        id: ids.warRecordedSubmission,
        placementId: ids.placement,
        recordedMinutes: 600,
        reportId: ids.warRecordedReport,
        revision: 1,
        status: "recorded",
        submittedAt: addDays(now, -21),
        submittedById: ids.studentUser,
      },
    ],
  });
  await db.narrativeSubmission.create({
    data: {
      documentId: ids.narrativeDocument,
      id: ids.narrativeSubmission,
      placementId: ids.placement,
      revision: 1,
      status: "in_review",
      submittedAt: addDays(now, -2),
      submittedById: ids.studentUser,
    },
  });

  // Rico holds a placement with one signed week and one Narrative in review.
  // The adviser file acts on this student, so the student file keeps Maria.
  await db.placement.create({
    data: {
      adviserId: ids.adviser,
      applicationId: ids.ricoApplication,
      companyId: ids.company,
      companyName: company.name,
      courseHours: 300,
      endsAt: addDays(now, 26),
      id: ids.ricoPlacement,
      profileId: ids.ricoProfile,
      programId: ids.program,
      sectionCourseCode: "BSCS4A",
      sectionCourseId: ids.sectionCourse,
      startsAt: addDays(now, -34),
      status: "active",
      studentName: "Rico Bautista",
      supervisorName: "Rafael Dizon",
      termId: ids.term,
    },
  });
  await db.weeklyAccomplishmentReport.create({
    data: {
      id: ids.ricoWarReport,
      placementId: ids.ricoPlacement,
      weekEnd: addDays(recordedWeek, 6),
      weekNumber: 1,
      weekStart: recordedWeek,
    },
  });
  await db.warSubmission.create({
    data: {
      contentSha256: "c".repeat(64),
      documentId: ids.ricoWarDocument,
      id: ids.ricoWarSubmission,
      placementId: ids.ricoPlacement,
      reportId: ids.ricoWarReport,
      revision: 1,
      status: "in_review",
      submittedAt: addDays(now, -3),
      submittedById: ids.rico,
    },
  });
  await db.narrativeSubmission.create({
    data: {
      documentId: ids.ricoNarrativeDocument,
      id: ids.ricoNarrativeSubmission,
      placementId: ids.ricoPlacement,
      revision: 1,
      status: "in_review",
      submittedAt: addDays(now, -1),
      submittedById: ids.rico,
    },
  });

  // Bea holds the finish-OJT journey. No signed week is recorded, so the PEF
  // stays closed. Her first report came back with a reason, and the corrected
  // revision waits for the adviser.
  await db.placement.create({
    data: {
      adviserId: ids.adviser,
      applicationId: ids.beaApplication,
      companyId: ids.company,
      companyName: company.name,
      courseHours: 300,
      endsAt: addDays(now, 24),
      id: ids.beaPlacement,
      profileId: ids.beaProfile,
      programId: ids.program,
      sectionCourseCode: "BSCS4A",
      sectionCourseId: ids.sectionCourse,
      startsAt: addDays(now, -36),
      status: "active",
      studentName: "Bea Navarro",
      supervisorName: "Rafael Dizon",
      termId: ids.term,
    },
  });
  await db.document.createMany({
    data: [
      {
        declaredType: "application/pdf",
        detectedType: "application/pdf",
        fileName: "bea-narrative.pdf",
        id: ids.beaNarrativeDocument,
        ownerId: ids.beaPlacement,
        ownerType: "placement",
        scanResult: "No threats found.",
        scanStatus: "ready",
        sizeBytes: 210_000,
        storageKey: `files/2026/11/${newId()}`,
        type: "narrative_report",
        uploadedById: ids.bea,
      },
      {
        declaredType: "application/pdf",
        detectedType: "application/pdf",
        fileName: "bea-narrative-r1.pdf",
        id: ids.beaNarrativeReturnedDocument,
        ownerId: ids.beaPlacement,
        ownerType: "placement",
        scanResult: "No threats found.",
        scanStatus: "ready",
        sizeBytes: 190_000,
        storageKey: `files/2026/11/${newId()}`,
        type: "narrative_report",
        uploadedById: ids.bea,
      },
    ],
  });
  await db.narrativeSubmission.createMany({
    data: [
      {
        decidedAt: addDays(now, -5),
        decidedById: ids.adviser,
        documentId: ids.beaNarrativeReturnedDocument,
        id: ids.beaNarrativeReturnedSubmission,
        placementId: ids.beaPlacement,
        returnReason:
          "The signed PEF is missing from the folder. Add the signed copy.",
        revision: 1,
        status: "returned",
        submittedAt: addDays(now, -7),
        submittedById: ids.bea,
      },
      {
        documentId: ids.beaNarrativeDocument,
        id: ids.beaNarrativeSubmission,
        placementId: ids.beaPlacement,
        revision: 2,
        status: "in_review",
        submittedAt: addDays(now, -1),
        submittedById: ids.bea,
      },
    ],
  });

  // Cleo holds the send journey. One recorded week reaches the target, and she
  // holds no report, so the PEF download and the send are open.
  const cleoWeek = weekStart(2);
  await db.placement.create({
    data: {
      adviserId: ids.adviser,
      applicationId: ids.cleoApplication,
      companyId: ids.company,
      companyName: company.name,
      courseHours: 300,
      endsAt: addDays(now, 22),
      id: ids.cleoPlacement,
      profileId: ids.cleoProfile,
      programId: ids.program,
      sectionCourseCode: "BSCS4A",
      sectionCourseId: ids.sectionCourse,
      startsAt: addDays(now, -30),
      status: "active",
      studentName: "Cleo Marquez",
      supervisorName: "Rafael Dizon",
      termId: ids.term,
    },
  });
  await db.weeklyAccomplishmentReport.create({
    data: {
      id: ids.cleoWarReport,
      placementId: ids.cleoPlacement,
      weekEnd: addDays(cleoWeek, 6),
      weekNumber: 1,
      weekStart: cleoWeek,
    },
  });
  await db.document.create({
    data: {
      declaredType: "application/pdf",
      detectedType: "application/pdf",
      fileName: "cleo-week.pdf",
      id: ids.cleoWarDocument,
      ownerId: ids.cleoPlacement,
      ownerType: "placement",
      scanResult: "No threats found.",
      scanStatus: "ready",
      sizeBytes: 120_000,
      storageKey: `files/2026/11/${newId()}`,
      type: "weekly_report",
      uploadedById: ids.cleo,
    },
  });
  await db.warSubmission.create({
    data: {
      contentSha256: "d".repeat(64),
      decidedAt: addDays(now, -16),
      decidedById: ids.adviser,
      documentId: ids.cleoWarDocument,
      id: ids.cleoWarSubmission,
      placementId: ids.cleoPlacement,
      recordedMinutes: 600,
      reportId: ids.cleoWarReport,
      revision: 1,
      status: "recorded",
      submittedAt: addDays(now, -17),
      submittedById: ids.cleo,
    },
  });

  // One published PEF for the section course, so the gate can hand out a link.
  await db.document.create({
    data: {
      declaredType: "application/pdf",
      detectedType: "application/pdf",
      fileName: "pef-v1.pdf",
      id: ids.pefTemplateDocument,
      ownerId: ids.sectionCourse,
      ownerType: "section_course",
      scanResult: "No threats found.",
      scanStatus: "ready",
      sizeBytes: 70_000,
      storageKey: `files/2026/11/${newId()}`,
      type: "ojt_template",
      uploadedById: ids.adviser,
    },
  });
  await db.ojtTemplate.create({
    data: {
      documentId: ids.pefTemplateDocument,
      id: ids.pefTemplate,
      instructions:
        "The adviser signs first. The supervisor evaluates and signs the same form.",
      kind: "performance_evaluation_form",
      publishedAt: addDays(now, -50),
      publishedById: ids.adviser,
      sectionCourseId: ids.sectionCourse,
      version: 1,
    },
  });

  // The three initial folder templates, so the checklist links each rule.
  const folderTemplates = [
    {
      documentId: ids.acceptanceTemplateDocument,
      id: ids.acceptanceTemplate,
      instructions: "The company representative signs the acceptance form.",
      kind: "company_acceptance" as const,
      storageKey: `files/2026/11/${newId()}`,
    },
    {
      documentId: ids.moaTemplateDocument,
      id: ids.moaTemplate,
      instructions:
        "The company and the school sign the draft MOA. A notary seals it.",
      kind: "memorandum_of_agreement" as const,
      storageKey: `files/2026/11/${newId()}`,
    },
    {
      documentId: ids.scrTemplateDocument,
      id: ids.scrTemplate,
      instructions: "The student and the parent or guardian sign the SCR.",
      kind: "statement_of_co_responsibility" as const,
      storageKey: `files/2026/11/${newId()}`,
    },
  ];
  await db.document.createMany({
    data: folderTemplates.map((row) => ({
      declaredType: "application/pdf",
      detectedType: "application/pdf",
      fileName: `${row.kind}-v1.pdf`,
      id: row.documentId,
      ownerId: ids.sectionCourse,
      ownerType: "section_course",
      scanResult: "No threats found.",
      scanStatus: "ready",
      sizeBytes: 70_000,
      storageKey: row.storageKey,
      type: "ojt_template",
      uploadedById: ids.adviser,
    })),
  });
  await db.ojtTemplate.createMany({
    data: folderTemplates.map((row) => ({
      documentId: row.documentId,
      id: row.id,
      instructions: row.instructions,
      kind: row.kind,
      publishedAt: addDays(now, -50),
      publishedById: ids.adviser,
      sectionCourseId: ids.sectionCourse,
      version: 1,
    })),
  });

  // One open recruitment request waits for an auditor.
  await db.recruitmentReviewRequest.create({
    data: {
      code: "rr-seed-registration",
      companyId: ids.company,
      id: ids.reviewRequest,
      kind: "company_registration",
    },
  });
  await db.recruitmentSubmission.create({
    data: {
      companyName: company.name,
      id: ids.reviewSubmission,
      registrationNumber: "SEC-9001",
      requestId: ids.reviewRequest,
      revision: 1,
      status: "in_review",
      submittedAt: addDays(now, -4),
      submittedById: ids.employer,
    },
  });
  await db.recruitmentEvidence.create({
    data: {
      documentId: ids.reviewEvidence,
      submissionId: ids.reviewSubmission,
    },
  });

  // One delivered notice, so the dashboard card has a row to read.
  await db.notification.create({
    data: {
      createdAt: addDays(now, -1),
      id: ids.notice,
      payload: { variables: { week: "3" } },
      readAt: null,
      recipientEmail: student.email,
      relatedId: ids.placement,
      relatedType: "war_submission",
      sentAt: addDays(now, -1),
      status: "sent",
      template: "student_war_recorded",
      userId: ids.studentUser,
    },
  });

  await db.dataSubjectRequest.create({
    data: {
      details: "Please provide a copy of my application records.",
      id: ids.request,
      profileId: ids.profile,
      status: "submitted",
      type: "access",
    },
  });

  /**
   * Issue 41: one adviser left the school mid-term. The account cannot sign
   * in, and it still names one section course and one live placement. The
   * Admin either restores the account or moves the work. No other test reads
   * this section, this student, or this placement.
   */
  await db.user.create({
    data: {
      deactivatedAt: addDays(now, -2),
      email: "e2e.recovery-adviser@lcc.edu.ph",
      emailVerified: true,
      id: ids.recoveryUser,
      name: "Noel Santiago",
      state: "deactivated",
    },
  });
  await db.account.create({
    data: {
      accountId: ids.recoveryUser,
      id: newId(),
      password: passwordHash,
      providerId: "credential",
      userId: ids.recoveryUser,
    },
  });
  await db.userRoleAssignment.create({
    data: {
      grantedBy: ids.admin,
      id: newId(),
      role: "ADVISER",
      scopeId: ids.recoverySection,
      scopeType: "SECTION",
      userId: ids.recoveryUser,
    },
  });
  await db.section.create({
    data: {
      code: "BSCS4B",
      id: ids.recoverySection,
      programId: ids.program,
      termId: ids.term,
      yearLevel: 4,
    },
  });
  await db.sectionCourse.create({
    data: {
      adviserId: ids.recoveryUser,
      id: ids.recoverySectionCourse,
      practicumCourseId: ids.course,
      sectionId: ids.recoverySection,
    },
  });
  await db.user.create({
    data: {
      email: "e2e.recovery-student@lcc.edu.ph",
      emailVerified: true,
      id: ids.recoveryStudent,
      name: "Rosa Villar",
      state: "active",
    },
  });
  await db.account.create({
    data: {
      accountId: ids.recoveryStudent,
      id: newId(),
      password: passwordHash,
      providerId: "credential",
      userId: ids.recoveryStudent,
    },
  });
  await db.userRoleAssignment.create({
    data: {
      grantedBy: ids.admin,
      id: newId(),
      role: "STUDENT",
      scopeId: ids.program,
      scopeType: "PROGRAM",
      userId: ids.recoveryStudent,
    },
  });
  await db.studentProfile.create({
    data: {
      email: "e2e.recovery-student@lcc.edu.ph",
      firstName: "Rosa",
      id: ids.recoveryProfile,
      lastName: "Villar",
      programId: ids.program,
      studentId: "20260014",
      userId: ids.recoveryStudent,
      yearLevel: 4,
    },
  });
  await db.courseEnrollment.create({
    data: {
      id: ids.recoveryEnrollment,
      profileId: ids.recoveryProfile,
      sectionCourseId: ids.recoverySectionCourse,
      status: "active",
      termId: ids.term,
    },
  });
  await db.document.create({
    data: {
      ...readyFile(ids.recoveryProfile, "resume", "recovery-resume.pdf"),
      id: ids.recoveryResume,
    },
  });
  await db.application.create({
    data: {
      consentAt: addDays(now, -30),
      decidedAt: addDays(now, -25),
      id: ids.recoveryApplication,
      postingId: ids.posting,
      profileId: ids.recoveryProfile,
      resumeDocumentId: ids.recoveryResume,
      status: "accepted",
      submittedAt: addDays(now, -30),
    },
  });
  await db.placement.create({
    data: {
      adviserId: ids.recoveryUser,
      applicationId: ids.recoveryApplication,
      companyId: ids.company,
      companyName: company.name,
      courseHours: 300,
      endsAt: addDays(now, 25),
      id: ids.recoveryPlacement,
      profileId: ids.recoveryProfile,
      programId: ids.program,
      sectionCourseCode: "BSCS4B",
      sectionCourseId: ids.recoverySectionCourse,
      startsAt: addDays(now, -20),
      status: "active",
      studentName: "Rosa Villar",
      supervisorName: "Rafael Dizon",
      termId: ids.term,
    },
  });

  mkdirSync(artifactsDir, { recursive: true });
  writeFileSync(
    fixturesPath,
    `${JSON.stringify(
      {
        admin: adminCredentials,
        company: {
          address: company.address,
          id: ids.company,
          name: company.name,
        },
        dataRequest: { id: ids.request },
        clearance: { id: ids.anaClearance },
        litoPlacement: { id: ids.litoPlacement },
        narrative: { submissionId: ids.narrativeSubmission },
        placement: {
          id: ids.placement,
          recordedMinutes: 600,
          studentCode: student.studentId,
        },
        recovery: {
          placementId: ids.recoveryPlacement,
          sectionCourseId: ids.recoverySectionCourse,
          sectionCode: "BSCS4B",
          staffName: "Noel Santiago",
          studentId: "20260014",
          userId: ids.recoveryUser,
        },
        review: { requestId: ids.reviewRequest },
        rico: {
          narrativeSubmissionId: ids.ricoNarrativeSubmission,
          placementId: ids.ricoPlacement,
          warSubmissionId: ids.ricoWarSubmission,
        },
        finishOjt: {
          email: "e2e.bea@lcc.edu.ph",
          narrativeSubmissionId: ids.beaNarrativeSubmission,
          placementId: ids.beaPlacement,
        },
        finishOjtSend: {
          email: "e2e.cleo@lcc.edu.ph",
          placementId: ids.cleoPlacement,
        },
        students: {
          ana: { email: "e2e.ana@lcc.edu.ph", profileId: ids.anaProfile },
          jose: { email: "e2e.jose@lcc.edu.ph", profileId: ids.joseProfile },
          lito: { email: "e2e.lito@lcc.edu.ph", profileId: ids.litoProfile },
          perla: {
            email: "e2e.perla@lcc.edu.ph",
            profileId: ids.perlaProfile,
          },
          omar: { email: "e2e.omar@lcc.edu.ph", profileId: ids.omarProfile },
          marco: {
            applicationId: ids.marcoApplication,
            email: "e2e.marco@lcc.edu.ph",
            profileId: ids.marcoProfile,
          },
        },
        studentOffers: {
          nina: {
            applyPostingId: ids.ninaApplyPosting,
            email: "e2e.nina@lcc.edu.ph",
            offerApplicationId: ids.ninaOfferApplication,
            offerId: ids.ninaOffer,
            offerPostingId: ids.ninaOfferPosting,
            profileId: ids.ninaProfile,
          },
          noa: {
            email: "e2e.noa@lcc.edu.ph",
            offerApplicationId: ids.noaOfferApplication,
            offerId: ids.noaOffer,
            profileId: ids.noaProfile,
          },
        },
        war: {
          draftReportId: ids.warDraftReport,
          signedReportId: ids.warSignedReport,
          signedSubmissionId: ids.warSignedSubmission,
        },
        section: { code: "BSCS4A", id: ids.section },
        sectionCourse: { id: ids.sectionCourse },
        student: {
          name: "Maria Clara Dela Rosa Santos",
          profileId: ids.profile,
          studentId: student.studentId,
        },
        term: { code: termCode, id: ids.term, name: termName },
        verificationCase: { id: ids.case },
      },
      null,
      2
    )}\n`
  );
};

await seed();
await db.$disconnect();
process.stdout.write(`Seeded the e2e database ${e2eDatabaseName}.\n`);
