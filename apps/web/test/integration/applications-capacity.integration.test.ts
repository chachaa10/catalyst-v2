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

  const term = await db.academicTerm.create({
    data: {
      academicYear: "2026-2027",
      code: "2026-1-capacity",
      endDate: offset(180),
      institutionId: institution,
      name: "2026-2027 Capacity Term",
      semester: "first",
      slug: "2026-1-capacity",
      startDate: offset(-30),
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

  const employer = await db.user.create({
    data: {
      email: "employer-capacity@test.local",
      givenName: "Evan",
      institutionId: institution,
      name: "Evan Employer",
      role: "company_representative",
      slug: "employer-capacity",
      status: "active",
      surname: "Company Representative",
    },
  });

  const company = await db.company.create({
    data: {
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
    },
  });

  await db.companyRepresentative.create({
    data: {
      companyId: company.id,
      email: employer.email,
      fullName: employer.name,
      isAuthorizedRepresentative: true,
      jobTitle: "Recruiter",
      slug: "capacity-representative",
      status: "active",
      userId: employer.id,
    },
  });

  const posting = await db.posting.create({
    data: {
      availableSlots: 1,
      companyId: company.id,
      createdById: employer.id,
      deadline: offset(30),
      description: "OJT developer training",
      location: "Cebu City",
      positionTitle: "OJT Developer",
      slug: "capacity-posting",
      status: "published",
      workArrangement: "onsite",
    },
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
      const student = await db.user.create({
        data: {
          email: `capacity-student-${suffix}@test.local`,
          givenName: "Student",
          institutionId: institution,
          name: `Capacity Student ${suffix}`,
          role: "student",
          slug: `capacity-student-${suffix}`,
          status: "active",
          surname: "Tester",
        },
      });

      await db.studentProfile.create({
        data: { studentId: studentNumber, userId: student.id },
      });

      const enrollment = await db.enrollment.create({
        data: {
          programId: program.id,
          sectionId: section.id,
          slug: `capacity-enrollment-${suffix}`,
          studentId: student.id,
          termId: term.id,
          yearLevel: 3,
        },
      });

      const application = await db.application.create({
        data: {
          enrollmentId: enrollment.id,
          postingId: posting.id,
          slug: `capacity-application-${suffix}`,
          status: "submitted",
          studentId: student.id,
        },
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
      seedClient.$disconnect(),
      firstClient.$disconnect(),
      secondClient.$disconnect(),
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

    const availability = await seedClient.$queryRaw<
      { live_offer_count: number; remaining_slots: number }[]
    >`SELECT live_offer_count, remaining_slots FROM vw_posting_availability WHERE slug = ${seeded.postingSlug}`;

    expect(availability).toStrictEqual([
      { live_offer_count: 2, remaining_slots: 1 },
    ]);
    await expect(
      seedClient.offer.count({ where: { status: "pending" } })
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
      seedClient.offer.count({
        where: { application: { slug: seeded.applicationSlugs[0] } },
      })
    ).resolves.toBe(1);
  });
});
