import { createPrismaClient } from "@catalyst-v2/db";

import { seedAdminOperationsFixture } from "./admin-operations.fixture";
import { seedAuthRolesFixture } from "./auth-roles.fixture";
import type { AuthRoleUser } from "./auth-roles.fixture";
import { guardE2eDatabase } from "./env";

export const uploadedFileSlug = async (
  databaseUrl: string,
  studentSlug: string,
  fileName: string
) => {
  const db = createPrismaClient({
    DATABASE_URL: guardE2eDatabase(databaseUrl),
  });

  try {
    const file = await db.file.findFirstOrThrow({
      where: { originalFilename: fileName, uploadedBy: { slug: studentSlug } },
      select: { slug: true },
    });

    return file.slug;
  } finally {
    await db.$disconnect();
  }
};

export const seedSessionRevocationFixture = async (databaseUrl: string) => {
  const url = guardE2eDatabase(databaseUrl);
  const key = crypto.randomUUID();

  const owner = {
    email: `session-${key}@example.com`,
    givenName: "Session",
    home: "/student",
    name: "Session Student",
    password: "SessionStudent1234!",
    role: "student",
    slug: `session-student-${key}`,
    surname: "Student",
  } satisfies AuthRoleUser;

  const {
    employer,
    placement: external,
    student,
  } = await seedAdminOperationsFixture(url, "session");

  const other = {
    email: student.email,
    givenName: "Ops",
    home: "/student",
    name: student.name,
    password: "OtherStudent1234!",
    role: "student",
    slug: student.slug,
    surname: "Placement",
  } satisfies AuthRoleUser;

  const { users } = await seedAuthRolesFixture(url, [owner, other]);
  const internalStudent = users.find((user) => user.slug === owner.slug);

  if (internalStudent === undefined) {
    throw new Error("Missing student for the internal placement.");
  }

  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const positionTitle = "Session boundary internship";
    const startDate = new Date("2026-06-01T00:00:00.000Z");

    const posting = await db.posting.create({
      data: {
        availableSlots: 1,
        companyId: external.companyId,
        createdById: employer.id,
        deadline: startDate,
        description: "Synthetic internal posting for session checks.",
        location: "Bocaue, Bulacan",
        positionTitle,
        schedule: "Weekdays",
        slug: `session-posting-${key}`,
        workArrangement: "onsite",
      },
    });

    const application = await db.application.create({
      data: {
        postingId: posting.id,
        slug: `session-application-${key}`,
        status: "offer_accepted",
        studentId: internalStudent.id,
      },
    });

    const internal = await db.placement.create({
      data: {
        adviserId: external.adviserId,
        applicationId: application.id,
        companyId: external.companyId,
        officialStartDate: startDate,
        positionTitle,
        postingId: posting.id,
        programId: external.programId,
        requiredHoursSnapshot: 300,
        sectionId: external.sectionId,
        slug: `session-record-${key}`,
        source: "internal",
        status: "active",
        studentId: internalStudent.id,
      },
    });

    await db.notification.createMany({
      data: [internal, external].map((placement) => ({
        slug: crypto.randomUUID(),
        recipientId: placement.studentId,
        notificationType: "announcement" as const,
        title: `Private update ${key} ${placement.source}`,
        subjectSlug: placement.slug,
        subjectType: "placement",
      })),
    });

    return { external, internal, other, owner, key };
  } finally {
    await db.$disconnect();
  }
};
