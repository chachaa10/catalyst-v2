import { sendOffer } from "@catalyst-v2/core/applications";
import type { Actor } from "@catalyst-v2/core/identity";
import { createAppLayer } from "@catalyst-v2/core/layers";
import type { Database } from "@catalyst-v2/db";
import { createPrismaClient } from "@db/index";
import { Effect, ManagedRuntime } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { testDatabaseUrl } from "./env";
import { outcomeOf, seedAdmin } from "./harness";
import { truncateTestDatabase } from "./truncate";

const databaseUrl = testDatabaseUrl();
const seedClient = createPrismaClient({ DATABASE_URL: databaseUrl });
const firstClient = createPrismaClient({ DATABASE_URL: databaseUrl });
const secondClient = createPrismaClient({ DATABASE_URL: databaseUrl });

const firstRuntime = ManagedRuntime.make(createAppLayer(firstClient));
const secondRuntime = ManagedRuntime.make(createAppLayer(secondClient));

const seedCapacityScenario = async (db: Database) => {
  const { institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);
  const now = new Date();
  const offset = (days: number) => new Date(now.getTime() + days * 86_400_000);

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "2026-1-capacity",
    endDate: offset(180).toISOString().slice(0, 10),
    institutionId: institution,
    name: "2026-2027 Capacity Term",
    semester: "first",
    slug: "2026-1-capacity",
    startDate: offset(-30).toISOString().slice(0, 10),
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

  const employer = await db.orm.public.User.create({
    email: "employer-capacity@test.local",
    givenName: "Evan",
    institutionId: institution,
    name: "Evan Employer",
    role: "company_representative",
    slug: "employer-capacity",
    status: "active",
    surname: "Company Representative",
  });

  const company = await db.orm.public.Company.create({
    address: "Cebu City",
    contactEmail: "hr@capacity.test",
    contactPhone: "032-123-4567",
    employerUserId: employer.id,
    industry: "Information Technology",
    institutionId: institution,
    registeredName: "Capacity Company",
    slug: "capacity-company",
    source: "employer_registered",
    status: "verified",
  });

  await db.orm.public.CompanyRepresentative.create({
    companyId: company.id,
    email: employer.email,
    fullName: employer.name,
    isAuthorizedRepresentative: true,
    jobTitle: "Recruiter",
    slug: "capacity-representative",
    status: "active",
    userId: employer.id,
  });

  const posting = await db.orm.public.Posting.create({
    availableSlots: 1,
    companyId: company.id,
    createdById: employer.id,
    deadline: offset(30).toISOString().slice(0, 10),
    description: "OJT developer training",
    location: "Cebu City",
    positionTitle: "OJT Developer",
    slug: "capacity-posting",
    status: "published",
    workArrangement: "onsite",
  });

  const employerActor: Actor = {
    assignmentId: employer.slug,
    role: "company_representative",
    scopeId: company.slug,
    scopeType: "company",
    userId: String(employer.id),
  };

  const createApplication = (studentNumber: string, suffix: number) =>
    Effect.promise(async () => {
      const student = await db.orm.public.User.create({
        email: `capacity-student-${suffix}@test.local`,
        givenName: "Student",
        institutionId: institution,
        name: `Capacity Student ${suffix}`,
        role: "student",
        slug: `capacity-student-${suffix}`,
        status: "active",
        surname: "Tester",
      });

      await db.orm.public.StudentProfile.create({
        studentId: studentNumber,
        userId: student.id,
      });

      const enrollment = await db.orm.public.Enrollment.create({
        programId: program.id,
        sectionId: section.id,
        slug: `capacity-enrollment-${suffix}`,
        studentId: student.id,
        termId: term.id,
        yearLevel: 3,
      });

      const application = await db.orm.public.Application.create({
        enrollmentId: enrollment.id,
        postingId: posting.id,
        slug: `capacity-application-${suffix}`,
        status: "submitted",
        studentId: student.id,
      });

      return application.slug;
    });

  const applicationSlugs = await Effect.runPromise(
    Effect.all(
      [createApplication("20261001", 1), createApplication("20261002", 2)],
      { concurrency: "unbounded" }
    )
  );

  return {
    actor: employerActor,
    applicationSlugs,
    postingSlug: posting.slug,
    responseDeadline: offset(7).toISOString(),
  };
};

describe("concurrent sendOffer without slot reservation", () => {
  afterAll(async () => {
    await firstRuntime.dispose();
    await secondRuntime.dispose();
    await Promise.all([
      seedClient.close(),
      firstClient.close(),
      secondClient.close(),
    ]);
  });

  it("allows concurrent offers across applications while pending offers reserve zero slots", async () => {
    await truncateTestDatabase(seedClient);
    const seeded = await seedCapacityScenario(seedClient);

    const outcomes = await Effect.runPromise(
      Effect.all(
        [
          Effect.promise(
            async () =>
              await firstRuntime.runPromise(
                outcomeOf(
                  sendOffer({
                    actor: seeded.actor,
                    applicationId: seeded.applicationSlugs[0],
                    responseDeadline: seeded.responseDeadline,
                  })
                )
              )
          ),
          Effect.promise(
            async () =>
              await secondRuntime.runPromise(
                outcomeOf(
                  sendOffer({
                    actor: seeded.actor,
                    applicationId: seeded.applicationSlugs[1],
                    responseDeadline: seeded.responseDeadline,
                  })
                )
              )
          ),
        ],
        { concurrency: "unbounded" }
      )
    );

    expect(outcomes).toStrictEqual([
      { code: "ok", message: "" },
      { code: "ok", message: "" },
    ]);

    const availability = await seedClient.query(
      seedClient.raw
        .sql`SELECT live_offer_count, remaining_slots FROM vw_posting_availability WHERE slug = ${seeded.postingSlug}`
        .returnsRow({
          live_offer_count: "pg/int8number@1",
          remaining_slots: "pg/int8number@1",
        })
        .build()
    );

    expect(availability).toStrictEqual([
      { live_offer_count: 2, remaining_slots: 1 },
    ]);
    await expect(
      seedClient.orm.public.Offer.where({ status: "pending" })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total)
    ).resolves.toBe(2);
  });

  it("enforces one pending offer per application under a concurrent race", async () => {
    await truncateTestDatabase(seedClient);
    const seeded = await seedCapacityScenario(seedClient);

    const outcomes = await Effect.runPromise(
      Effect.all(
        [
          Effect.promise(
            async () =>
              await firstRuntime.runPromise(
                outcomeOf(
                  sendOffer({
                    actor: seeded.actor,
                    applicationId: seeded.applicationSlugs[0],
                    responseDeadline: seeded.responseDeadline,
                  })
                )
              )
          ),
          Effect.promise(
            async () =>
              await secondRuntime.runPromise(
                outcomeOf(
                  sendOffer({
                    actor: seeded.actor,
                    applicationId: seeded.applicationSlugs[0],
                    responseDeadline: seeded.responseDeadline,
                  })
                )
              )
          ),
        ],
        { concurrency: "unbounded" }
      )
    );

    expect(outcomes.filter((outcome) => outcome.code === "ok")).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome.code !== "ok")).toStrictEqual([
      { code: "CONFLICT", message: "The application holds an open offer." },
    ]);
    await expect(
      seedClient.orm.public.Offer.where((x) =>
        x.application.some((r) => r.slug.eq(seeded.applicationSlugs[0]))
      )
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total)
    ).resolves.toBe(1);
  });
});
