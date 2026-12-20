import {
  applicationConflictError,
  expireOffers,
  withdrawApplication,
} from "@catalyst-v2/core/applications";
import type { Actor } from "@catalyst-v2/core/identity";
import { queueAdminNotice } from "@catalyst-v2/core/notifications";
import { withTransaction } from "@catalyst-v2/core/transaction";
import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const seedDueOffer = async (db: Database) => {
  const { actor, institutionId } = await seedAdmin(db);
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
      registeredName: "Acme Transaction Co",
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
      role: "employer",
      slug: "employer-1",
      status: "active",
      surname: "Employer",
    },
  });

  const student = await db.user.create({
    data: {
      email: "student-51@test.local",
      givenName: "Olga",
      institutionId: institution,
      name: "Olga Offered",
      role: "student",
      slug: "student-51",
      status: "active",
      surname: "Offered",
    },
  });

  await db.studentProfile.create({
    data: { studentId: "20260051", userId: student.id },
  });

  const enrollment = await db.enrollment.create({
    data: {
      programId: program.id,
      sectionId: section.id,
      slug: "enrollment-51",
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
      slug: "application-due",
      status: "offered",
      studentId: student.id,
    },
  });

  const offer = await db.offer.create({
    data: {
      applicationId: application.id,
      expiresAt: new Date("2026-01-01T00:00:00.000Z"),
      offeredById: employer.id,
      slug: "offer-due",
      status: "pending",
    },
  });

  return { actor, application, institutionId, offer, student };
};

const studentActorFor = (
  institutionId: string,
  student: { id: bigint; slug: string }
) =>
  ({
    assignmentId: student.slug,
    role: "student",
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(student.id),
  }) satisfies Actor;

describe("the scoped transaction service", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("commits the expired application, audit row and notice outbox row together", async () => {
    await withTestDatabase(async ({ db, run, transactionStarts }) => {
      const seeded = await seedDueOffer(db);

      const result = await run(
        expireOffers({ actor: seeded.actor, now: "2026-06-01T00:00:00.000Z" })
      );

      const application = await db.application.findUniqueOrThrow({
        where: { slug: seeded.application.slug },
      });

      const offer = await db.offer.findUniqueOrThrow({
        where: { slug: seeded.offer.slug },
      });

      const auditRows = await db.auditLog.findMany({
        select: { action: true, actorRole: true, entitySlug: true },
        where: { action: "offer.expire" },
      });

      const notifications = await db.notification.findMany({
        select: {
          recipientId: true,
          subjectSlug: true,
          subjectType: true,
          title: true,
        },
        where: { subjectSlug: seeded.offer.slug },
      });

      const jobs = await db.job.findMany({
        select: { jobType: true, status: true },
        where: { subjectType: "notification" },
      });

      expect({
        applicationStatus: application.status,
        auditRows,
        expired: result.expired,
        jobs,
        notifications: notifications.map((row) => ({
          recipientId: String(row.recipientId),
          subjectSlug: row.subjectSlug,
          subjectType: row.subjectType,
          title: row.title,
        })),
        offerStatus: offer.status,
        respondedAt: offer.respondedAt?.toISOString(),
        transactionStarts: transactionStarts(),
      }).toStrictEqual({
        applicationStatus: "expired",
        auditRows: [
          {
            action: "offer.expire",
            actorRole: "admin",
            entitySlug: "offer-due",
          },
        ],
        expired: 1,
        jobs: [{ jobType: "email_notification", status: "pending" }],
        notifications: [
          {
            recipientId: String(seeded.student.id),
            subjectSlug: "offer-due",
            subjectType: "offer",
            title: "Your offer expired",
          },
        ],
        offerStatus: "expired",
        respondedAt: "2026-06-01T00:00:00.000Z",
        transactionStarts: 1,
      });
    });
  });

  it("joins a nested transaction call without opening a second transaction", async () => {
    await withTestDatabase(async ({ db, run, transactionStarts }) => {
      const seeded = await seedDueOffer(db);

      const result = await run(
        withTransaction(
          expireOffers({
            actor: seeded.actor,
            now: "2026-06-01T00:00:00.000Z",
          })
        )
      );

      expect({
        expired: result.expired,
        transactionStarts: transactionStarts(),
      }).toStrictEqual({ expired: 1, transactionStarts: 1 });
    });
  });

  it("rolls back the application change, audit row and notice outbox row after a late failure", async () => {
    await withTestDatabase(async ({ db, run, transactionStarts }) => {
      const seeded = await seedDueOffer(db);

      const failure = await run(
        withTransaction(
          Effect.gen(function* lateFailure() {
            yield* expireOffers({
              actor: seeded.actor,
              now: "2026-06-01T00:00:00.000Z",
            });

            return yield* Effect.fail(
              applicationConflictError("offer_expired")
            );
          })
        ).pipe(
          Effect.match({
            onFailure: (error) => error,
            onSuccess: () => null,
          })
        )
      );

      const application = await db.application.findUniqueOrThrow({
        where: { slug: seeded.application.slug },
      });

      const offer = await db.offer.findUniqueOrThrow({
        where: { slug: seeded.offer.slug },
      });

      const auditCount = await db.auditLog.count({
        where: { action: "offer.expire" },
      });

      const notificationCount = await db.notification.count({
        where: { subjectSlug: seeded.offer.slug },
      });

      const jobCount = await db.job.count({
        where: { subjectType: "notification" },
      });

      expect({
        applicationStatus: application.status,
        auditCount,
        failureTag: failure?._tag,
        jobCount,
        notificationCount,
        offerStatus: offer.status,
        respondedAt: offer.respondedAt?.toISOString() ?? null,
        transactionStarts: transactionStarts(),
      }).toStrictEqual({
        applicationStatus: "offered",
        auditCount: 0,
        failureTag: "ApplicationConflictError",
        jobCount: 0,
        notificationCount: 0,
        offerStatus: "pending",
        respondedAt: null,
        transactionStarts: 1,
      });
    });
  });

  it("opens the withdraw application transaction in the use case and commits all rows", async () => {
    await withTestDatabase(async ({ db, run, transactionStarts }) => {
      const seeded = await seedDueOffer(db);
      const actor = studentActorFor(seeded.institutionId, seeded.student);

      const result = await run(
        withdrawApplication({
          actor,
          applicationId: seeded.application.slug,
          reason: "Found another placement",
        })
      );

      const application = await db.application.findUniqueOrThrow({
        where: { slug: seeded.application.slug },
      });

      const offer = await db.offer.findUniqueOrThrow({
        where: { slug: seeded.offer.slug },
      });

      const auditRows = await db.auditLog.findMany({
        orderBy: { action: "asc" },
        select: { action: true, entitySlug: true },
        where: { action: { in: ["application.withdraw", "offer.withdraw"] } },
      });

      expect({
        applicationStatus: application.status,
        auditRows,
        offerStatus: offer.status,
        resultStatus: result.status,
        transactionStarts: transactionStarts(),
      }).toStrictEqual({
        applicationStatus: "withdrawn",
        auditRows: [
          {
            action: "application.withdraw",
            entitySlug: seeded.application.slug,
          },
          { action: "offer.withdraw", entitySlug: seeded.offer.slug },
        ],
        offerStatus: "withdrawn",
        resultStatus: "withdrawn",
        transactionStarts: 1,
      });
    });
  });

  it("joins the outer transaction for withdraw application and rolls back all rows on a late failure", async () => {
    await withTestDatabase(async ({ db, run, transactionStarts }) => {
      const seeded = await seedDueOffer(db);
      const actor = studentActorFor(seeded.institutionId, seeded.student);

      const failure = await run(
        withTransaction(
          Effect.gen(function* lateWithdrawFailure() {
            yield* withdrawApplication({
              actor,
              applicationId: seeded.application.slug,
              reason: "Found another placement",
            });

            return yield* applicationConflictError("offer_expired");
          })
        ).pipe(
          Effect.match({
            onFailure: (error) => error,
            onSuccess: () => null,
          })
        )
      );

      const application = await db.application.findUniqueOrThrow({
        where: { slug: seeded.application.slug },
      });

      const offer = await db.offer.findUniqueOrThrow({
        where: { slug: seeded.offer.slug },
      });

      const auditCount = await db.auditLog.count({
        where: { action: "application.withdraw" },
      });

      expect({
        applicationStatus: application.status,
        auditCount,
        failureTag: failure?._tag,
        offerStatus: offer.status,
        transactionStarts: transactionStarts(),
      }).toStrictEqual({
        applicationStatus: "offered",
        auditCount: 0,
        failureTag: "ApplicationConflictError",
        offerStatus: "pending",
        transactionStarts: 1,
      });
    });
  });

  it("opens one transaction for queue admin notice and writes the notification and job together", async () => {
    await withTestDatabase(async ({ db, run, transactionStarts }) => {
      const { actor } = await seedAdmin(db);

      const result = await run(
        queueAdminNotice({
          recipient: {
            email: "ada-admin@test.local",
            userId: actor.userId,
          },
          relatedId: null,
          relatedType: null,
          template: "admin_company_submission",
          variables: { company: "Acme" },
        })
      );

      const notifications = await db.notification.findMany({
        select: {
          notificationType: true,
          recipientId: true,
          subjectType: true,
          title: true,
        },
        where: { recipientId: BigInt(actor.userId) },
      });

      const jobs = await db.job.findMany({
        select: { jobType: true, subjectType: true },
        where: { subjectType: "notification" },
      });

      expect({
        jobs,
        notificationCount: notifications.length,
        notificationTitle: notifications[0]?.title,
        transactionStarts: transactionStarts(),
        queued: result.id.length > 0,
      }).toStrictEqual({
        jobs: [{ jobType: "email_notification", subjectType: "notification" }],
        notificationCount: 1,
        notificationTitle: "New company account: Acme",
        transactionStarts: 1,
        queued: true,
      });
    });
  });

  it("joins the outer transaction for queue admin notice and rolls back the notification and job", async () => {
    await withTestDatabase(async ({ db, run, transactionStarts }) => {
      const { actor } = await seedAdmin(db);

      const failure = await run(
        withTransaction(
          Effect.gen(function* lateQueueFailure() {
            yield* queueAdminNotice({
              recipient: {
                email: "ada-admin@test.local",
                userId: actor.userId,
              },
              relatedId: null,
              relatedType: null,
              template: "admin_company_submission",
              variables: { company: "Acme" },
            });

            return yield* applicationConflictError("offer_expired");
          })
        ).pipe(
          Effect.match({
            onFailure: (error) => error,
            onSuccess: () => null,
          })
        )
      );

      const notificationCount = await db.notification.count();
      const jobCount = await db.job.count();

      expect({
        failureTag: failure?._tag,
        jobCount,
        notificationCount,
        transactionStarts: transactionStarts(),
      }).toStrictEqual({
        failureTag: "ApplicationConflictError",
        jobCount: 0,
        notificationCount: 0,
        transactionStarts: 1,
      });
    });
  });
});
