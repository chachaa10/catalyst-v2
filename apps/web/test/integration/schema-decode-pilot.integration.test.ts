import { getStudentApplicationDetail } from "@catalyst-v2/core/applications";
import type { Actor } from "@catalyst-v2/core/identity";
import { listNoticesByStatus } from "@catalyst-v2/core/notifications";
import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const seedStudentApplication = async (db: Database) => {
  const { institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

  const term = await db.academicTerm.create({
    data: {
      academicYear: "2026-2027",
      code: "2026-1",
      endDate: new Date("2026-12-18"),
      institutionId: institution,
      name: "2026-2027 First Semester",
      semester: "first",
      slug: "2026-1",
      startDate: new Date("2026-08-16"),
      status: "active",
    },
  });

  const program = await db.program.create({
    data: {
      abbreviation: "BSIT",
      institutionId: institution,
      name: "BS Information Technology",
      ojtStartYear: 3,
      requiredHoursDefault: 300,
      slug: "bsit",
      totalYearLevels: 4,
    },
  });

  const section = await db.section.create({
    data: {
      generatedName: "BSIT 3-A",
      programId: program.id,
      sectionIdentifier: "A",
      slug: "bsit-3a",
      termId: term.id,
      yearLevel: 3,
    },
  });

  const company = await db.company.create({
    data: {
      address: "Cebu City",
      contactEmail: "hr@acme.test",
      contactPhone: "032-123-4567",
      industry: "Information Technology",
      institutionId: institution,
      registeredName: "Acme Decode Co",
      slug: "acme",
      source: "employer_registered",
      status: "verified",
    },
  });

  const employer = await db.user.create({
    data: {
      email: "employer@test.local",
      givenName: "Evan",
      institutionId: institution,
      name: "Evan Employer",
      role: "company_representative",
      slug: "employer-1",
      status: "active",
      surname: "Company Representative",
    },
  });

  const student = await db.user.create({
    data: {
      email: "student@test.local",
      givenName: "Olga",
      institutionId: institution,
      name: "Olga Offered",
      role: "student",
      slug: "student-1",
      status: "active",
      surname: "Offered",
    },
  });

  await db.studentProfile.create({
    data: { studentId: "20260001", userId: student.id },
  });

  const enrollment = await db.enrollment.create({
    data: {
      programId: program.id,
      sectionId: section.id,
      slug: "enrollment-1",
      studentId: student.id,
      termId: term.id,
      yearLevel: 3,
    },
  });

  const posting = await db.posting.create({
    data: {
      availableSlots: 2,
      companyId: company.id,
      createdById: employer.id,
      deadline: new Date("2026-12-31"),
      description: "OJT developer training",
      location: "Cebu City",
      positionTitle: "OJT Developer",
      slug: "posting-1",
      status: "published",
      workArrangement: "onsite",
    },
  });

  const application = await db.application.create({
    data: {
      enrollmentId: enrollment.id,
      postingId: posting.id,
      slug: "application-1",
      status: "submitted",
      studentId: student.id,
    },
  });

  const actor: Actor = {
    assignmentId: student.slug,
    role: "student",
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(student.id),
  };

  return { actor, application };
};

describe("schema decode pilot persistence", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("maps a malformed application audit row to a typed database error", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seeded = await seedStudentApplication(db);

      await db.auditLog.create({
        data: {
          action: "application.interview",
          actorId: BigInt(seeded.actor.userId),
          actorRole: "student",
          entitySlug: seeded.application.slug,
          entityType: "application",
          newValues: ["broken"],
        },
      });

      const failure = await run(
        getStudentApplicationDetail({
          actor: seeded.actor,
          applicationId: seeded.application.slug,
        }).pipe(
          Effect.match({
            onFailure: (error) => error,
            onSuccess: () => null,
          })
        )
      );

      expect(failure).toMatchObject({
        _tag: "ApplicationDatabaseError",
        reason: "read_application",
        transient: true,
      });
    });
  });

  it("maps a malformed notification job payload to a typed database error", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const notification = await db.notification.create({
        data: {
          body: "Queued body text",
          notificationType: "deadline",
          recipientId: BigInt(actor.userId),
          slug: "notice-malformed-1",
          title: "Queued subject",
        },
      });

      await db.job.create({
        data: {
          attempts: 0,
          idempotencyKey: "notification:notice-malformed-1",
          jobType: "email_notification",
          payload: { template: 42, variables: "broken" },
          status: "pending",
          subjectId: notification.id,
          subjectSlug: notification.slug,
          subjectType: "notification",
        },
      });

      const failure = await run(
        listNoticesByStatus({ actor, status: null }).pipe(
          Effect.match({
            onFailure: (error) => error,
            onSuccess: () => null,
          })
        )
      );

      expect(failure).toMatchObject({
        _tag: "NotificationDatabaseError",
        reason: "read_notices",
        transient: true,
      });
    });
  });
});
