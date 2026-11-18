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

  await db.dataSubjectRequest.create({
    data: {
      details: "Please provide a copy of my application records.",
      id: ids.request,
      profileId: ids.profile,
      status: "submitted",
      type: "access",
    },
  });

  mkdirSync(artifactsDir, { recursive: true });
  writeFileSync(
    fixturesPath,
    `${JSON.stringify(
      {
        admin: adminCredentials,
        company: { id: ids.company, name: company.name },
        dataRequest: { id: ids.request },
        placement: { id: ids.placement, studentCode: student.studentId },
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
