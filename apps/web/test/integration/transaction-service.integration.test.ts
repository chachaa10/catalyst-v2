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

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "2026-1",
    endDate: "2026-12-18",
    institutionId: institution,
    name: "2026-2027 First Semester",
    semester: "first",
    slug: "2026-1",
    startDate: "2026-08-16",
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: institution,
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "bsit",
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "bsit-3a",
    termId: term.id,
    yearLevel: 3,
  });

  const company = await db.orm.public.Company.create({
    address: "Cebu City",
    contactEmail: "hr@acme.test",
    contactPhone: "032-123-4567",
    industry: "Information Technology",
    institutionId: institution,
    registeredName: "Acme Transaction Co",
    slug: "acme",
    source: "employer_registered",
    status: "verified",
  });

  const employer = await db.orm.public.User.create({
    email: "employer@test.local",
    givenName: "Evan",
    institutionId: institution,
    name: "Evan Employer",
    role: "company_representative",
    slug: "employer-1",
    status: "active",
    surname: "Company Representative",
  });

  const student = await db.orm.public.User.create({
    email: "student-51@test.local",
    givenName: "Olga",
    institutionId: institution,
    name: "Olga Offered",
    role: "student",
    slug: "student-51",
    status: "active",
    surname: "Offered",
  });

  await db.orm.public.StudentProfile.create({
    studentId: "20260051",
    userId: student.id,
  });

  const enrollment = await db.orm.public.Enrollment.create({
    programId: program.id,
    sectionId: section.id,
    slug: "enrollment-51",
    studentId: student.id,
    termId: term.id,
    yearLevel: 3,
  });

  const posting = await db.orm.public.Posting.create({
    availableSlots: 2,
    companyId: company.id,
    createdById: employer.id,
    deadline: "2026-12-31",
    description: "OJT developer training",
    location: "Cebu City",
    positionTitle: "OJT Developer",
    slug: "posting-1",
    status: "published",
    workArrangement: "onsite",
  });

  const application = await db.orm.public.Application.create({
    enrollmentId: enrollment.id,
    postingId: posting.id,
    slug: "application-due",
    status: "offered",
    studentId: student.id,
  });

  const offer = await db.orm.public.Offer.create({
    applicationId: application.id,
    expiresAt: new Date("2026-01-01T00:00:00.000Z"),
    offeredById: employer.id,
    slug: "offer-due",
    status: "pending",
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
    await withTestDatabase(async ({ db, run }) => {
      const seeded = await seedDueOffer(db);

      const result = await run(
        expireOffers({ actor: seeded.actor, now: "2026-06-01T00:00:00.000Z" })
      );

      const application = await db.orm.public.Application.where({
        slug: seeded.application.slug,
      }).firstOrThrow();

      const offer = await db.orm.public.Offer.where({
        slug: seeded.offer.slug,
      }).firstOrThrow();

      const auditRows = await db.orm.public.AuditLog.where({
        action: "offer.expire",
      })
        .select("action", "actorRole", "entitySlug")
        .all();

      const notifications = await db.orm.public.Notification.where({
        subjectSlug: seeded.offer.slug,
      })
        .select("recipientId", "subjectSlug", "subjectType", "title")
        .all();

      const jobs = await db.orm.public.Job.where({
        subjectType: "notification",
      })
        .select("jobType", "status")
        .all();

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
      });
    });
  });

  it("joins a nested transaction call without opening a second transaction", async () => {
    await withTestDatabase(async ({ db, run }) => {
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
      }).toStrictEqual({ expired: 1 });
    });
  });

  it("rolls back the application change, audit row and notice outbox row after a late failure", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seeded = await seedDueOffer(db);

      const failure = await run(
        withTransaction(
          Effect.gen(function* lateFailure() {
            yield* expireOffers({
              actor: seeded.actor,
              now: "2026-06-01T00:00:00.000Z",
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

      const application = await db.orm.public.Application.where({
        slug: seeded.application.slug,
      }).firstOrThrow();

      const offer = await db.orm.public.Offer.where({
        slug: seeded.offer.slug,
      }).firstOrThrow();

      const auditCount = await db.orm.public.AuditLog.where({
        action: "offer.expire",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const notificationCount = await db.orm.public.Notification.where({
        subjectSlug: seeded.offer.slug,
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const jobCount = await db.orm.public.Job.where({
        subjectType: "notification",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      expect({
        applicationStatus: application.status,
        auditCount,
        failureTag: failure?._tag,
        jobCount,
        notificationCount,
        offerStatus: offer.status,
        respondedAt: offer.respondedAt?.toISOString() ?? null,
      }).toStrictEqual({
        applicationStatus: "offered",
        auditCount: 0,
        failureTag: "ApplicationConflictError",
        jobCount: 0,
        notificationCount: 0,
        offerStatus: "pending",
        respondedAt: null,
      });
    });
  });

  it("opens the withdraw application transaction in the use case and commits all rows", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seeded = await seedDueOffer(db);
      const actor = studentActorFor(seeded.institutionId, seeded.student);

      const result = await run(
        withdrawApplication({
          actor,
          applicationId: seeded.application.slug,
          reason: "Found another placement",
        })
      );

      const application = await db.orm.public.Application.where({
        slug: seeded.application.slug,
      }).firstOrThrow();

      const offer = await db.orm.public.Offer.where({
        slug: seeded.offer.slug,
      }).firstOrThrow();

      const auditRows = await db.orm.public.AuditLog.where((x) =>
        x.action.in(["application.withdraw", "offer.withdraw"])
      )
        .select("action", "entitySlug")
        .orderBy((x) => x.action.asc())
        .all();

      expect({
        applicationStatus: application.status,
        auditRows,
        offerStatus: offer.status,
        resultStatus: result.status,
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
      });
    });
  });

  it("joins the outer transaction for withdraw application and rolls back all rows on a late failure", async () => {
    await withTestDatabase(async ({ db, run }) => {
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

      const application = await db.orm.public.Application.where({
        slug: seeded.application.slug,
      }).firstOrThrow();

      const offer = await db.orm.public.Offer.where({
        slug: seeded.offer.slug,
      }).firstOrThrow();

      const auditCount = await db.orm.public.AuditLog.where({
        action: "application.withdraw",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      expect({
        applicationStatus: application.status,
        auditCount,
        failureTag: failure?._tag,
        offerStatus: offer.status,
      }).toStrictEqual({
        applicationStatus: "offered",
        auditCount: 0,
        failureTag: "ApplicationConflictError",
        offerStatus: "pending",
      });
    });
  });

  it("opens one transaction for queue admin notice and writes the notification and job together", async () => {
    await withTestDatabase(async ({ db, run }) => {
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

      const notifications = await db.orm.public.Notification.where({
        recipientId: BigInt(actor.userId),
      })
        .select("notificationType", "recipientId", "subjectType", "title")
        .all();

      const jobs = await db.orm.public.Job.where({
        subjectType: "notification",
      })
        .select("jobType", "subjectType")
        .all();

      expect({
        jobs,
        notificationCount: notifications.length,
        notificationTitle: notifications[0]?.title,
        queued: result.id.length > 0,
      }).toStrictEqual({
        jobs: [{ jobType: "email_notification", subjectType: "notification" }],
        notificationCount: 1,
        notificationTitle: "New company account: Acme",
        queued: true,
      });
    });
  });

  it("joins the outer transaction for queue admin notice and rolls back the notification and job", async () => {
    await withTestDatabase(async ({ db, run }) => {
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

      const notificationCount = await db.orm.public.Notification.aggregate(
        (a) => ({ total: a.count() })
      ).then((r) => r.total);

      const jobCount = await db.orm.public.Job.aggregate((a) => ({
        total: a.count(),
      })).then((r) => r.total);

      expect({
        failureTag: failure?._tag,
        jobCount,
        notificationCount,
      }).toStrictEqual({
        failureTag: "ApplicationConflictError",
        jobCount: 0,
        notificationCount: 0,
      });
    });
  });
});
