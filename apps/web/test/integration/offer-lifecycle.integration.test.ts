import assert from "node:assert/strict";

import {
  compareStudentOffers,
  decideOfferExtension,
  expireOffers,
  getApplicationOfferContext,
  getOfferCompanyPdf,
  getStudentOfferDetail,
  reissueOffer,
  requestOfferExtension,
  respondToOffer,
  runOfferDeadlineJobs,
  sendOffer,
  withdrawOffer,
} from "@catalyst-v2/core/applications";
import type { Actor } from "@catalyst-v2/core/identity";
import { runPostingDeadlineJobs } from "@catalyst-v2/core/internships";
import { createAppLayer } from "@catalyst-v2/core/layers";
import { createExternalRegistrationService } from "@catalyst-v2/core/placements";
import type { Database } from "@catalyst-v2/db";
import { createPrismaClient } from "@db/index";
import { ManagedRuntime, Effect } from "effect";
import { afterAll, describe, it } from "vite-plus/test";

import { testDatabaseUrl } from "./env";
import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";
import { truncateTestDatabase } from "./truncate";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * DAY_MS);

const actorOf = (
  user: { id: bigint; slug: string },
  role: Actor["role"],
  scopeId: string,
  scopeType: Actor["scopeType"]
) =>
  ({
    assignmentId: user.slug,
    role,
    scopeId,
    scopeType,
    userId: String(user.id),
  }) satisfies Actor;

const seedOfferWorld = async (
  db: Database,
  input?: { studentCount?: number; manilaTarget?: number }
) => {
  const { actor: adminActor, institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);
  const now = new Date();
  const studentCount = input?.studentCount ?? 4;

  const makeUser = async (slug: string, role: Actor["role"]) =>
    await db.orm.public.User.create({
      email: `${slug}@offer.test`,
      givenName: "Test",
      institutionId: institution,
      name: slug,
      role,
      slug,
      status: "active",
      surname: "User",
    });

  const representative = await makeUser(
    "offer-representative",
    "company_representative"
  );

  const company = await db.orm.public.Company.create({
    address: "Manila",
    contactEmail: representative.email,
    contactPhone: "02-8123-4567",
    employerUserId: representative.id,
    industry: "Technology",
    institutionId: institution,
    registeredName: "Offer Test Company",
    slug: "offer-test-company",
    source: "employer_registered",
    status: "verified",
  });

  const representativeRow = await db.orm.public.CompanyRepresentative.create({
    companyId: company.id,
    email: representative.email,
    fullName: representative.name,
    isAuthorizedRepresentative: true,
    jobTitle: "Recruiter",
    slug: "offer-representative-member",
    status: "active",
    userId: representative.id,
  });

  const manilaLocation = await db.orm.public.CompanyBranch.create({
    address: "Manila",
    companyId: company.id,
  });

  const cebuLocation = await db.orm.public.CompanyBranch.create({
    address: "Cebu City",
    companyId: company.id,
  });

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "2026-1-offer",
    endDate: addDays(now, 180).toISOString().slice(0, 10),
    institutionId: institution,
    name: "2026-2027 Offer Term",
    semester: "first",
    slug: "2026-1-offer",
    startDate: addDays(now, -30).toISOString().slice(0, 10),
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: institution,
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "offer-bsit",
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "offer-bsit-3a",
    termId: term.id,
    yearLevel: 3,
  });

  const students = await Promise.all(
    Array.from({ length: studentCount }, async (...[, index]) => {
      const suffix = index + 1;
      const user = await makeUser(`offer-student-${suffix}`, "student");

      await db.orm.public.StudentProfile.create({
        studentId: String(20_263_000 + suffix),
        userId: user.id,
      });
      await db.orm.public.Enrollment.create({
        programId: program.id,
        sectionId: section.id,
        slug: `offer-enrollment-${suffix}`,
        status: "enrolled",
        studentId: user.id,
        termId: term.id,
        yearLevel: 3,
      });

      return {
        actor: actorOf(user, "student", institutionId, "institution"),
        user,
      };
    })
  );

  const draftPosting = await db.orm.public.Posting.include("branches").create({
    allowanceCategory: "with_allowance",
    allowanceCentavos: 50_000n,
    availableSlots: (input?.manilaTarget ?? 1) + 2,
    branchBased: true,
    branches: (branches) =>
      branches.create([
        { locationId: manilaLocation.id, target: input?.manilaTarget ?? 1 },
        { locationId: cebuLocation.id, target: 2 },
      ]),
    companyId: company.id,
    createdById: representative.id,
    deadline: addDays(now, 30).toISOString().slice(0, 10),
    description: "Build and test software applications with the team.",
    eligibleAllPrograms: true,
    location: "Manila, Cebu City",
    positionTitle: "OJT Software Developer",
    responsibilities: "Write code and review changes with a mentor.",
    schedule: "Monday to Friday, 8 AM to 5 PM",
    slug: "offer-posting",
    status: "draft",
    workArrangement: "onsite",
  });

  const posting = await db.orm.public.Posting.where({ id: draftPosting.id })
    .include("branches")
    .updateFirst({ publishedAt: now, status: "published" });

  if (posting === null) {
    throw new Error("Missing published posting");
  }

  const manilaBranch = posting.branches.find(
    (branch) => branch.locationId === manilaLocation.id
  );

  const cebuBranch = posting.branches.find(
    (branch) => branch.locationId === cebuLocation.id
  );

  if (manilaBranch === undefined || cebuBranch === undefined) {
    throw new Error("Missing seeded posting branches");
  }

  const applications = await Promise.all(
    students.map(async (student, index) => {
      const enrollment = await db.orm.public.Enrollment.where({
        studentId: student.user.id,
      }).firstOrThrow();

      return await db.orm.public.Application.create({
        branchId: manilaBranch.id,
        enrollmentId: enrollment.id,
        postingId: posting.id,
        slug: `offer-application-${index + 1}`,
        status: "submitted",
        studentId: student.user.id,
      });
    })
  );

  return {
    adminActor,
    applications,
    cebuBranch,
    company,
    institutionId,
    manilaBranch,
    posting,
    program,
    representative,
    representativeActor: actorOf(
      representative,
      "company_representative",
      company.slug,
      "company"
    ),
    representativeRow,
    section,
    students,
    term,
  };
};

type OfferWorld = Awaited<ReturnType<typeof seedOfferWorld>>;

const studentAt = (world: OfferWorld, index: number) => {
  const student = world.students[index];

  if (student === undefined) {
    throw new Error("Missing seeded student");
  }

  return student;
};

const applicationAt = (world: OfferWorld, index: number) => {
  const application = world.applications[index];

  if (application === undefined) {
    throw new Error("Missing seeded application");
  }

  return application;
};

const createBranchPosting = async (
  db: Database,
  world: OfferWorld,
  slug: string
) => {
  const draftPosting = await db.orm.public.Posting.include("branches").create({
    availableSlots: 1,
    branchBased: true,
    branches: (branches) =>
      branches.create([
        { locationId: world.manilaBranch.locationId, target: 1 },
      ]),
    companyId: world.company.id,
    createdById: world.representative.id,
    deadline: addDays(new Date(), 30).toISOString().slice(0, 10),
    description: "Support role for comparison testing.",
    eligibleAllPrograms: true,
    location: "Manila",
    positionTitle: `Role ${slug}`,
    slug,
    status: "draft",
    workArrangement: "onsite",
  });

  const posting = await db.orm.public.Posting.where({ id: draftPosting.id })
    .include("branches")
    .updateFirst({ publishedAt: new Date(), status: "published" });

  if (posting === null) {
    throw new Error("Missing published posting");
  }

  const [branch] = posting.branches;
  const student = studentAt(world, 0);

  const enrollment = await db.orm.public.Enrollment.where({
    studentId: student.user.id,
  }).firstOrThrow();

  if (branch === undefined) {
    throw new Error("Missing branch");
  }

  const application = await db.orm.public.Application.create({
    branchId: branch.id,
    enrollmentId: enrollment.id,
    postingId: posting.id,
    slug: `${slug}-application`,
    status: "submitted",
    studentId: student.user.id,
  });

  return { application, branch, posting };
};

describe("internship offer lifecycle", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it.each(["external", "internal"] as const)(
    "confirms only the %s winner and preserves the loser on retry",
    async (winner) => {
      const db = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });
      const runtime = ManagedRuntime.make(createAppLayer(db));
      const run = runtime.runPromise;

      try {
        await truncateTestDatabase(db);
        const world = await seedOfferWorld(db);
        const { actor, user } = studentAt(world, 0);
        const application = applicationAt(world, 0);

        const adviser = await db.orm.public.User.create({
          email: "assigned@offer.test",
          givenName: "Assigned",
          institutionId: BigInt(world.institutionId),
          name: "Assigned Adviser",
          role: "adviser",
          slug: "assigned",
          status: "active",
          surname: "Adviser",
        });

        await db.orm.public.AdviserAssignment.create({
          adviserId: adviser.id,
          assignedById: BigInt(world.adminActor.userId),
          programId: world.program.id,
          sectionId: world.section.id,
          slug: "assigned-section",
          termId: world.term.id,
        });

        const proof = await db.orm.public.File.create({
          mimeType: "application/pdf",
          originalFilename: "acceptance.pdf",
          scanStatus: "clean",
          sizeBytes: 2048n,
          slug: "acceptance",
          storageKey: "files/acceptance",
          uploadedById: user.id,
        });

        const request = await db.orm.public.ExternalPlacementRequest.create({
          slug: "external-review",
          studentId: user.id,
          enrollmentId: application.enrollmentId,
          companyId: world.company.id,
          companyReviewStatus: "not_required",
          positionTitle: "External intern",
          supervisorName: "Supervisor",
          supervisorContact: "supervisor@offer.test",
          workLocation: "Manila",
          schedule: "Weekdays",
          proofOfAcceptanceFileId: proof.id,
          status: "submitted",
          submittedAt: new Date(),
        });

        const service = createExternalRegistrationService();

        const reviewer = actorOf(
          adviser,
          "adviser",
          world.institutionId,
          "institution"
        );

        const other = { ...reviewer, userId: world.adminActor.userId };
        assert.deepEqual(await run(service.reviews(other)), []);
        await assert.rejects(run(service.reviewProof(other, request.slug)));
        await assert.rejects(
          run(service.approveRequest({ actor: other, requestId: request.slug }))
        );
        const reviews = await run(service.reviews(reviewer));
        const evidence = await run(service.reviewProof(reviewer, request.slug));
        assert.equal(reviews[0]?.slug, request.slug);
        assert.equal(evidence.fileName, proof.originalFilename);
        await run(
          service.approveRequest({ actor: reviewer, requestId: request.slug })
        );

        const issued = await run(
          sendOffer({
            actor: world.representativeActor,
            applicationId: application.slug,
            branchId: String(world.manilaBranch.id),
          })
        );

        const external = async () =>
          await run(
            service.confirmPlacement({
              actor,
              requestId: request.slug,
              acknowledged: true,
            })
          );

        const internal = async () =>
          await run(
            respondToOffer({
              actor,
              offerId: issued.offer.id,
              response: "accept",
              acknowledged: true,
            })
          );

        const [win, lose] =
          winner === "external"
            ? ([external, internal] as const)
            : ([internal, external] as const);

        await db.orm.public.ProgramCohortSettings.create({
          slug: "locked-target",
          programId: world.program.id,
          termId: world.term.id,
          requiredHours: 450,
          pefThresholdHours: 430,
          lockedAt: new Date(),
          createdById: BigInt(world.adminActor.userId),
        });
        await db.execute(
          db.raw
            .sql`ALTER TABLE notifications ADD CONSTRAINT reject_confirmation CHECK (subject_type <> 'placement')`
            .affectedCount()
            .build()
        );

        try {
          await assert.rejects(win());
          assert.equal(
            await db.orm.public.Placement.aggregate((a) => ({
              total: a.count(),
            })).then((r) => r.total),
            0
          );
          assert.equal(
            await db.orm.public.Offer.where({ status: "pending" })
              .aggregate((a) => ({ total: a.count() }))
              .then((r) => r.total),
            1
          );
          assert.equal(
            await db.orm.public.ExternalPlacementRequest.where({
              status: "approved",
            })
              .aggregate((a) => ({ total: a.count() }))
              .then((r) => r.total),
            1
          );
          assert.equal(
            await db.orm.public.AuditLog.where((x) =>
              x.action.in(["offer.accept", "external.confirm"])
            )
              .aggregate((a) => ({ total: a.count() }))
              .then((r) => r.total),
            0
          );
        } finally {
          await db.execute(
            db.raw
              .sql`ALTER TABLE notifications DROP CONSTRAINT reject_confirmation`
              .affectedCount()
              .build()
          );
        }

        const [winningResponse, losingResponse] = await db.transaction(
          async (tx) => {
            await tx.query(
              tx.raw
                .sql`SELECT id FROM "users" WHERE "id" = ${user.id} FOR UPDATE`
                .returnsRow({ id: tx.sql.public.users.columns.id })
                .build()
            );

            const waitForLocks: (
              count: number,
              attempt?: number
            ) => Promise<void> = async (count: number, attempt = 0) => {
              if (attempt >= 500) {
                assert.fail("Confirmation did not reach the student lock");
              }

              const [row] = await tx.query(
                tx.raw
                  .sql`SELECT count(*) AS blocked FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%users%FOR UPDATE%'`
                  .returnsRow({ blocked: "pg/int8@1" })
                  .build()
              );

              if (Number(row?.blocked) >= count) {
                return;
              }

              await tx.execute(
                tx.raw.sql`SELECT 1 FROM pg_stat_clear_snapshot()`
                  .affectedCount()
                  .build()
              );

              await waitForLocks(count, attempt + 1);
            };

            const first = win();
            await waitForLocks(1);

            const second = lose()
              .then(() => false)
              .catch(() => true);

            await waitForLocks(2);

            return [first, second] as const;
          }
        );

        await winningResponse;
        assert.equal(await losingResponse, true);
        await assert.rejects(lose());
        await assert.rejects(win());

        const placements = await db.orm.public.Placement.where({
          studentId: user.id,
        }).all();

        assert.equal(placements.length, 1);
        assert.equal(placements[0]?.source, winner);
        assert.equal(placements[0]?.requiredHoursSnapshot, 450);

        const notice = await db.orm.public.Notification.where({
          subjectType: "placement",
          recipientId: user.id,
        }).firstOrThrow();

        assert.equal(
          await db.orm.public.Job.where({
            subjectSlug: notice.slug,
            jobType: "email_notification",
          })
            .aggregate((a) => ({ total: a.count() }))
            .then((r) => r.total),
          1
        );

        const companyNotice = await db.orm.public.Notification.where({
          subjectSlug: application.slug,
          recipientId: world.representative.id,
          title:
            winner === "external" ? "Application closed" : "Offer accepted",
        }).firstOrThrow();

        if (winner === "external") {
          assert.equal(
            companyNotice.body,
            "This student is no longer available for this internship."
          );
        }

        assert.equal(placements[0]?.officialStartDate, null);
        assert.equal(placements[0]?.deployedAt, null);
        assert.equal(placements[0]?.carryOverMinutes, 0);

        const resolved = await db.orm.public.Offer.where({
          slug: issued.offer.id,
        }).firstOrThrow();

        assert.equal(
          resolved.status,
          winner === "external" ? "withdrawn" : "accepted"
        );

        if (winner === "external") {
          assert.equal(
            resolved.withdrawnReason,
            "This student is no longer available for this internship."
          );
        }

        assert.equal(placements[0]?.status, "pending_requirements");
        assert.equal(placements[0]?.enrollmentId, application.enrollmentId);

        const finalRequest = await db.orm.public.ExternalPlacementRequest.where(
          { id: request.id }
        ).firstOrThrow();

        assert.equal(
          finalRequest.status,
          winner === "external" ? "confirmed" : "withdrawn"
        );
        assert.equal(
          await db.orm.public.Job.where({
            jobType: "offer_reminder",
            subjectSlug: issued.offer.id,
            status: "pending",
          })
            .aggregate((a) => ({ total: a.count() }))
            .then((r) => r.total),
          0
        );
        assert.equal(
          await db.orm.public.AuditLog.where((x) =>
            x.action.in(["offer.accept", "external.confirm"])
          )
            .aggregate((a) => ({ total: a.count() }))
            .then((r) => r.total),
          1
        );
        assert.equal(
          await db.orm.public.Notification.where({
            subjectSlug: placements[0]?.slug ?? "",
          })
            .aggregate((a) => ({ total: a.count() }))
            .then((r) => r.total),
          1
        );
      } finally {
        await runtime.dispose();
        await truncateTestDatabase(db);
        await db.close();
      }
    }
  );

  it("issues one pending offer per application with snapshot, letter, alternate branch, target warning, PDF and comparison", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedOfferWorld(db);

      const pdf = await db.orm.public.File.create({
        mimeType: "application/pdf",
        originalFilename: "offer-terms.pdf",
        scanStatus: "clean",
        sizeBytes: 2048n,
        slug: "offer-company-pdf",
        storageKey: "files/2026/12/offer-company-pdf",
        uploadedById: world.representative.id,
      });

      const started = Date.now();

      const first = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: applicationAt(world, 0).slug,
          branchId: String(world.cebuBranch.id),
          companyPdfDocumentId: pdf.slug,
          senderNote: "We look forward to working with you.",
        })
      );

      const deadlineMs = new Date(first.offer.responseDeadline).getTime();

      assert.ok(deadlineMs >= started + 7 * DAY_MS);
      assert.ok(deadlineMs <= Date.now() + 7 * DAY_MS);
      assert.equal(first.offer.versionNo, 1);
      assert.deepEqual(first.targetWarning, {
        confirmedPlacements: 0,
        exceedsTarget: false,
        pendingOffers: 0,
        projectedTotal: 1,
        proposedOffers: 1,
        target: 2,
      });

      const stored = await db.orm.public.Offer.where({
        slug: first.offer.id,
      }).firstOrThrow();

      assert.equal(stored.offeredBranchId, world.cebuBranch.id);
      assert.equal(stored.appliedBranchId, world.manilaBranch.id);
      assert.notEqual(stored.termsSnapshot, null);
      assert.notEqual(stored.letterSnapshot, null);
      assert.equal(stored.companyPdfFileId, pdf.id);
      assert.equal(stored.versionNo, 1);

      const second = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: applicationAt(world, 1).slug,
          branchId: String(world.cebuBranch.id),
          responseDeadline: addDays(new Date(), 3).toISOString(),
        })
      );

      const third = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: applicationAt(world, 2).slug,
          branchId: String(world.cebuBranch.id),
          responseDeadline: addDays(new Date(), 3).toISOString(),
        })
      );

      assert.equal(second.targetWarning?.pendingOffers, 1);
      assert.equal(second.targetWarning?.exceedsTarget, false);
      assert.deepEqual(third.targetWarning, {
        confirmedPlacements: 0,
        exceedsTarget: true,
        pendingOffers: 2,
        projectedTotal: 3,
        proposedOffers: 1,
        target: 2,
      });

      const duplicate = await run(
        outcomeOf(
          sendOffer({
            actor: world.representativeActor,
            applicationId: applicationAt(world, 0).slug,
            branchId: String(world.cebuBranch.id),
          })
        )
      );

      assert.deepEqual(duplicate, {
        code: "CONFLICT",
        message: "The application holds an open offer.",
      });

      const detail = await run(
        getStudentOfferDetail({
          actor: studentAt(world, 0).actor,
          offerId: first.offer.id,
        })
      );

      assert.equal(detail.alternateLocation, true);
      assert.equal(detail.appliedLocation, "Manila");
      assert.equal(detail.offeredLocation, "Cebu City");
      assert.deepEqual(
        detail.availableLocations.map((branch) => branch.address),
        ["Manila", "Cebu City"]
      );
      assert.ok(detail.letter.body.includes("Offer Test Company"));
      assert.equal(detail.companyPdf?.fileName, "offer-terms.pdf");
      assert.equal(detail.preview.requiresAlternateBranchConsent, true);
      assert.deepEqual(detail.preview.targetSummary, {
        confirmedPlacements: 0,
        exceedsTarget: false,
        pendingOffers: 2,
        projectedIfAccepted: 1,
        target: 2,
      });
      assert.equal(detail.history.length, 1);

      const companyPdf = await run(
        getOfferCompanyPdf({
          actor: studentAt(world, 0).actor,
          offerId: first.offer.id,
        })
      );

      assert.equal(companyPdf.fileName, "offer-terms.pdf");

      const context = await run(
        getApplicationOfferContext({
          actor: world.representativeActor,
          applicationId: applicationAt(world, 2).slug,
        })
      );

      assert.equal(context.offers.length, 1);
      assert.equal(
        context.offers[0]?.letter.body.includes("OJT Software Developer"),
        true
      );

      const cebuContext = context.branches.find(
        (branch) => branch.id === String(world.cebuBranch.id)
      );

      assert.equal(cebuContext?.exceedsTarget, true);

      const secondPosting = await createBranchPosting(
        db,
        world,
        "offer-compare-two"
      );

      const thirdPosting = await createBranchPosting(
        db,
        world,
        "offer-compare-three"
      );

      const compareSecond = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: secondPosting.application.slug,
          responseDeadline: addDays(new Date(), 4).toISOString(),
        })
      );

      const compareThird = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: thirdPosting.application.slug,
          responseDeadline: addDays(new Date(), 4).toISOString(),
        })
      );

      const compared = await run(
        compareStudentOffers({
          actor: studentAt(world, 0).actor,
          offerIds: [
            first.offer.id,
            compareSecond.offer.id,
            compareThird.offer.id,
          ],
        })
      );

      assert.equal(compared.length, 3);
      assert.deepEqual(
        compared.map((offer) => offer.versionNo),
        [1, 1, 1]
      );
      assert.deepEqual(
        await run(
          outcomeOf(
            compareStudentOffers({
              actor: studentAt(world, 0).actor,
              offerIds: [
                first.offer.id,
                compareSecond.offer.id,
                compareThird.offer.id,
                first.offer.id,
              ],
            })
          )
        ),
        {
          code: "VALIDATION",
          message: "Choose up to 3 offers to compare.",
        }
      );
    });
  });

  it("honors ten valid offers for a branch with a target of five", async () => {
    const db = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });
    const runtime = ManagedRuntime.make(createAppLayer(db));
    const run = runtime.runPromise;

    try {
      await truncateTestDatabase(db);

      const world = await seedOfferWorld(db, {
        manilaTarget: 5,
        studentCount: 10,
      });

      const issued = await run(
        Effect.forEach(
          world.applications,
          (application) =>
            sendOffer({
              actor: world.representativeActor,
              applicationId: application.slug,
              branchId: String(world.manilaBranch.id),
            }),
          { concurrency: 1 }
        )
      );

      assert.equal(issued.length, 10);

      for (const [index, result] of issued.entries()) {
        assert.equal(result.targetWarning?.exceedsTarget, index >= 5);
      }

      const acceptRange = async (start: number, end: number) =>
        await run(
          Effect.forEach(
            issued.slice(start, end),
            ({ offer }, index) =>
              respondToOffer({
                acknowledged: true,
                actor: studentAt(world, start + index).actor,
                offerId: offer.id,
                response: "accept",
              }),
            { concurrency: 3 }
          )
        );

      const readBranch = async () =>
        await db.orm.public.PostingBranch.where({
          id: world.manilaBranch.id,
        }).firstOrThrow();

      const first = await acceptRange(0, 4);
      const below = await readBranch();
      assert.equal(below.targetReachedAt, null);
      const crossing = await acceptRange(4, 6);
      const threshold = await readBranch();
      assert.ok(threshold.targetReachedAt);
      const remaining = await acceptRange(6, 10);
      const accepted = [...first, ...crossing, ...remaining];

      const reached = await db.orm.public.PostingBranch.where({
        id: world.manilaBranch.id,
      }).firstOrThrow();

      assert.deepEqual(reached.targetReachedAt, threshold.targetReachedAt);
      assert.equal(
        await db.orm.public.Job.where((x) =>
          x.idempotencyKey.like(`posting-target:${reached.id}:%`)
        )
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        3
      );

      const close = await db.orm.public.Job.where({
        idempotencyKey: `posting-target:${reached.id}:close`,
      }).firstOrThrow();

      assert.ok(close.nextAttemptAt);
      assert.deepEqual(
        await run(runPostingDeadlineJobs({ now: threshold.targetReachedAt })),
        ["processed"]
      );
      const reminderAt = new Date(close.nextAttemptAt.getTime() - 2 * DAY_MS);
      assert.deepEqual(await run(runPostingDeadlineJobs({ now: reminderAt })), [
        "processed",
      ]);
      assert.deepEqual(
        await run(runPostingDeadlineJobs({ now: close.nextAttemptAt })),
        ["processed"]
      );
      assert.deepEqual(
        await run(runPostingDeadlineJobs({ now: close.nextAttemptAt })),
        []
      );

      const closed = await db.orm.public.PostingBranch.where({
        id: reached.id,
      }).firstOrThrow();

      assert.deepEqual(closed.closedAt, close.nextAttemptAt);
      assert.deepEqual(closed.targetReachedAt, reached.targetReachedAt);

      for (const result of accepted) {
        assert.equal(
          result.confirmation?.acceptedBranchId,
          String(world.manilaBranch.id)
        );
      }
    } finally {
      await runtime.dispose();
      await truncateTestDatabase(db);
      await db.close();
    }
  });

  it("enforces exact deadline expiry, accepts alternate branch consent with placement branch, and preserves outcomes across withdraw, decline, expiry and reissue", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedOfferWorld(db, { studentCount: 4 });

      const offer = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: applicationAt(world, 0).slug,
          branchId: String(world.cebuBranch.id),
          responseDeadline: addDays(new Date(), 2).toISOString(),
        })
      );

      const alternateWithoutConsent = await run(
        outcomeOf(
          respondToOffer({
            acknowledged: true,
            actor: studentAt(world, 0).actor,
            offerId: offer.offer.id,
            response: "accept",
          })
        )
      );

      assert.equal(alternateWithoutConsent.code, "VALIDATION");

      const accepted = await run(
        respondToOffer({
          acknowledged: true,
          actor: studentAt(world, 0).actor,
          alternateBranchAcknowledged: true,
          offerId: offer.offer.id,
          response: "accept",
        })
      );

      const storedAccepted = await db.orm.public.Offer.where({
        slug: offer.offer.id,
      }).firstOrThrow();

      const acceptedApplication = await db.orm.public.Application.where({
        slug: applicationAt(world, 0).slug,
      }).firstOrThrow();

      const placement = await db.orm.public.Placement.where({
        applicationId: acceptedApplication.id,
      }).firstOrThrow();

      assert.equal(
        accepted.confirmation?.acceptedBranchId,
        String(world.cebuBranch.id)
      );
      assert.equal(accepted.confirmation?.workLocation, "Cebu City");
      assert.equal(storedAccepted.acceptedBranchId, world.cebuBranch.id);
      assert.notEqual(storedAccepted.alternateBranchConsentAt, null);
      assert.equal(placement.branchId, world.cebuBranch.id);
      assert.equal(placement.workLocation, "Cebu City");
      await db.orm.public.Placement.where({ id: placement.id }).updateFirst({
        status: "completed",
      });

      const completedContext = await run(
        getApplicationOfferContext({
          actor: world.representativeActor,
          applicationId: applicationAt(world, 1).slug,
        })
      );

      assert.equal(
        completedContext.branches.find(
          (row) => row.id === String(world.cebuBranch.id)
        )?.confirmedPlacements,
        1
      );
      assert.equal(
        completedContext.branches.find(
          (row) => row.id === String(world.manilaBranch.id)
        )?.confirmedPlacements,
        0
      );

      const secondOffer = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: applicationAt(world, 1).slug,
          responseDeadline: addDays(new Date(), 2).toISOString(),
        })
      );

      const withdrawn = await run(
        withdrawOffer({
          actor: world.representativeActor,
          offerId: secondOffer.offer.id,
          reason: "Correcting the offered terms.",
        })
      );

      const storedWithdrawn = await db.orm.public.Offer.where({
        slug: secondOffer.offer.id,
      }).firstOrThrow();

      assert.equal(withdrawn.application.status, "shortlisted");
      assert.equal(storedWithdrawn.status, "withdrawn");
      assert.equal(
        storedWithdrawn.withdrawnReason,
        "Correcting the offered terms."
      );

      const reissued = await run(
        reissueOffer({
          actor: world.representativeActor,
          offerId: secondOffer.offer.id,
          responseDeadline: addDays(new Date(), 5).toISOString(),
          senderNote: "Updated terms.",
        })
      );

      assert.equal(reissued.offer.versionNo, 2);
      assert.equal(reissued.offer.previousOfferId, secondOffer.offer.id);

      const declined = await run(
        respondToOffer({
          actor: studentAt(world, 1).actor,
          offerId: reissued.offer.id,
          reason: "I chose another role.",
          response: "decline",
        })
      );

      const storedDeclined = await db.orm.public.Offer.where({
        slug: reissued.offer.id,
      }).firstOrThrow();

      assert.equal(declined.offer.status, "declined");
      assert.equal(storedDeclined.declineReason, "I chose another role.");

      const thirdOffer = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: applicationAt(world, 2).slug,
          responseDeadline: addDays(new Date(), 2).toISOString(),
        })
      );

      const thirdRow = await db.orm.public.Offer.where({
        slug: thirdOffer.offer.id,
      }).firstOrThrow();

      const exactDeadline = new Date(Date.now() + 60_000);

      await db.orm.public.Offer.where({ id: thirdRow.id }).updateFirst({
        expiresAt: exactDeadline,
      });

      const beforeDeadline = await run(
        expireOffers({
          actor: world.adminActor,
          now: new Date(exactDeadline.getTime() - 1).toISOString(),
        })
      );

      assert.equal(beforeDeadline.expired, 0);

      const atDeadline = await run(
        expireOffers({
          actor: world.adminActor,
          now: exactDeadline.toISOString(),
        })
      );

      assert.equal(atDeadline.expired, 1);

      const storedExpired = await db.orm.public.Offer.where({
        slug: thirdOffer.offer.id,
      }).firstOrThrow();

      const expiredApplication = await db.orm.public.Application.where({
        slug: applicationAt(world, 2).slug,
      }).firstOrThrow();

      assert.equal(storedExpired.status, "expired");
      assert.equal(expiredApplication.status, "expired");

      const renewedAfterExpiry = await run(
        reissueOffer({
          actor: world.representativeActor,
          offerId: thirdOffer.offer.id,
          responseDeadline: addDays(new Date(), 4).toISOString(),
        })
      );

      assert.equal(renewedAfterExpiry.offer.versionNo, 2);
      assert.equal(
        renewedAfterExpiry.offer.previousOfferId,
        thirdOffer.offer.id
      );

      const context = await run(
        getApplicationOfferContext({
          actor: world.representativeActor,
          applicationId: applicationAt(world, 2).slug,
        })
      );

      assert.deepEqual(
        context.offers.map((item) => item.status),
        ["pending", "expired"]
      );
    });
  });

  it("keeps deadline unchanged on extension requests, approves before expiry with reminder replacement, and rejects approval after expiry", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedOfferWorld(db, { studentCount: 2 });

      const sent = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: applicationAt(world, 0).slug,
          responseDeadline: addDays(new Date(), 6).toISOString(),
        })
      );

      const offerRow = await db.orm.public.Offer.where({
        slug: sent.offer.id,
      }).firstOrThrow();

      const initialDeadline = offerRow.expiresAt?.toISOString() ?? "";

      const initialJobs = await db.orm.public.Job.where({
        jobType: "offer_reminder",
      })
        .select("idempotencyKey", "nextAttemptAt", "status")
        .orderBy((x) => x.idempotencyKey.asc())
        .all();

      assert.equal(initialJobs.length, 2);
      assert.ok(
        initialJobs.every(
          (job) =>
            job.idempotencyKey?.includes(":24h") === true ||
            job.idempotencyKey?.includes(":2h") === true
        )
      );

      const requestedUntil = addDays(new Date(), 10);

      const requested = await run(
        requestOfferExtension({
          actor: studentAt(world, 0).actor,
          offerId: sent.offer.id,
          reason: "Waiting for school clearance.",
          requestedUntil: requestedUntil.toISOString(),
        })
      );

      assert.equal(requested.request.status, "pending");

      const unchangedOffer = await db.orm.public.Offer.where({
        slug: sent.offer.id,
      }).firstOrThrow();

      assert.equal(unchangedOffer.expiresAt?.toISOString(), initialDeadline);

      const reminderCount = await db.orm.public.Job.where({
        jobType: "offer_reminder",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      assert.equal(reminderCount, 2);

      const thread = await db.orm.public.CommunicationThread.where({
        subjectType: "internship_application",
      })
        .include("threadMessages")
        .first();

      assert.ok(
        thread?.threadMessages.some((message) =>
          message.body.includes("extension")
        ) === true
      );

      const approved = await run(
        decideOfferExtension({
          actor: world.representativeActor,
          approvedDeadline: requestedUntil.toISOString(),
          decision: "approve",
          reason: "Approved once.",
          requestId: requested.request.id,
        })
      );

      assert.equal(
        approved.offer.responseDeadline,
        requestedUntil.toISOString()
      );

      const replacedJobs = await db.orm.public.Job.where({
        jobType: "offer_reminder",
      })
        .select("idempotencyKey", "status")
        .orderBy((x) => x.idempotencyKey.asc())
        .all();

      assert.equal(replacedJobs.length, 2);
      assert.equal(
        replacedJobs.every(
          (job) =>
            job.idempotencyKey?.includes(requestedUntil.toISOString()) === true
        ),
        true
      );

      const storedRequest = await db.orm.public.OfferExtensionRequest.where({
        slug: requested.request.id,
      }).firstOrThrow();

      assert.equal(storedRequest.status, "approved");

      const deniedOffer = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: applicationAt(world, 1).slug,
          responseDeadline: addDays(new Date(), 3).toISOString(),
        })
      );

      const deniedRequest = await run(
        requestOfferExtension({
          actor: studentAt(world, 1).actor,
          offerId: deniedOffer.offer.id,
          requestedUntil: addDays(new Date(), 9).toISOString(),
        })
      );

      const deniedOfferBefore = await db.orm.public.Offer.where({
        slug: deniedOffer.offer.id,
      }).firstOrThrow();

      const deniedDeadline = deniedOfferBefore.expiresAt?.toISOString();

      const denied = await run(
        decideOfferExtension({
          actor: world.representativeActor,
          decision: "deny",
          reason: "Deadline stays.",
          requestId: deniedRequest.request.id,
        })
      );

      assert.equal(denied.offer.responseDeadline, deniedDeadline);

      const deniedOfferAfter = await db.orm.public.Offer.where({
        slug: deniedOffer.offer.id,
      }).firstOrThrow();

      assert.equal(deniedOfferAfter.expiresAt?.toISOString(), deniedDeadline);

      await db.orm.public.Offer.where({ slug: sent.offer.id }).updateFirst({
        expiresAt: new Date(Date.now() - 1000),
      });

      const sentApplication = await db.orm.public.Application.where({
        slug: applicationAt(world, 0).slug,
      }).firstOrThrow();

      const lateRequest = await db.orm.public.OfferExtensionRequest.create({
        applicationId: sentApplication.id,
        offerId: offerRow.id,
        requestedById: studentAt(world, 0).user.id,
        requestedUntil: addDays(new Date(), 12),
        slug: "late-extension-request",
        status: "pending",
      });

      const lateApproval = await run(
        outcomeOf(
          decideOfferExtension({
            actor: world.representativeActor,
            decision: "approve",
            requestId: lateRequest.slug,
          })
        )
      );

      assert.equal(lateApproval.code, "CONFLICT");

      const expiredOffer = await db.orm.public.Offer.where({
        slug: sent.offer.id,
      }).firstOrThrow();

      assert.equal(expiredOffer.status, "expired");
    });
  });

  it("sends current reminders, skips obsolete reminders, allows issue after ordinary closure and blocks Phase 4 restrictions", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedOfferWorld(db, { studentCount: 3 });

      const sent = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: applicationAt(world, 0).slug,
          responseDeadline: addDays(new Date(), 3).toISOString(),
        })
      );

      const offerRow = await db.orm.public.Offer.where({
        slug: sent.offer.id,
      }).firstOrThrow();

      const deadline = offerRow.expiresAt ?? new Date(0);
      const reminderAt24 = new Date(deadline.getTime() - 24 * HOUR_MS);

      const ran = await run(
        runOfferDeadlineJobs({ now: new Date(reminderAt24.getTime() + 1000) })
      );

      assert.equal(ran.reminders, 1);

      const reminders = await db.orm.public.Notification.where({
        notificationType: "offer",
        subjectSlug: sent.offer.id,
      }).all();

      assert.ok(
        reminders.some((notice) => notice.title.includes("approaching"))
      );

      const atTwoHours = new Date(deadline.getTime() - 2 * HOUR_MS + 1000);
      const secondRun = await run(runOfferDeadlineJobs({ now: atTwoHours }));

      assert.equal(secondRun.reminders, 1);

      const pendingReminderJobs = await db.orm.public.Job.where({
        jobType: "offer_reminder",
        status: "pending",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      assert.equal(pendingReminderJobs, 0);

      const lapsed = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: applicationAt(world, 1).slug,
          responseDeadline: new Date(Date.now() + HOUR_MS).toISOString(),
        })
      );

      const lapsedJobs = await db.orm.public.Job.where((x) =>
        x.idempotencyKey.like(`offer-reminder:${lapsed.offer.id}:%`)
      )
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      assert.equal(lapsedJobs, 0);

      await db.orm.public.Posting.where({ id: world.posting.id }).updateFirst({
        closedAt: new Date(),
        status: "closed",
      });

      const afterClosure = await run(
        sendOffer({
          actor: world.representativeActor,
          applicationId: applicationAt(world, 2).slug,
        })
      );

      assert.notEqual(afterClosure.offer.responseDeadline, "");

      const third = await run(
        outcomeOf(
          sendOffer({
            actor: world.representativeActor,
            applicationId: applicationAt(world, 2).slug,
          })
        )
      );

      assert.equal(third.code, "CONFLICT");

      await db.orm.public.Posting.where({ id: world.posting.id }).updateFirst({
        archivedAt: new Date(),
      });

      const archived = await run(
        outcomeOf(
          sendOffer({
            actor: world.representativeActor,
            applicationId: applicationAt(world, 2).slug,
          })
        )
      );

      assert.equal(archived.code, "CONFLICT");

      await db.orm.public.Posting.where({ id: world.posting.id }).updateFirst({
        archivedAt: null,
      });
      await db.orm.public.Company.where({ id: world.company.id }).updateFirst({
        status: "pending_verification",
      });

      const reviewBlocked = await run(
        outcomeOf(
          sendOffer({
            actor: world.representativeActor,
            applicationId: applicationAt(world, 2).slug,
          })
        )
      );

      assert.equal(reviewBlocked.code, "CONFLICT");

      await db.orm.public.Company.where({ id: world.company.id }).updateFirst({
        status: "verified",
      });
      await db.orm.public.CompanyRepresentative.where({
        id: world.representativeRow.id,
      }).updateFirst({ isAuthorizedRepresentative: false });

      const authorityBlocked = await run(
        outcomeOf(
          sendOffer({
            actor: world.representativeActor,
            applicationId: applicationAt(world, 2).slug,
          })
        )
      );

      assert.equal(authorityBlocked.code, "CONFLICT");
    });
  });
});
