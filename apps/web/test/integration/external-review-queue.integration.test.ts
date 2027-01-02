import assert from "node:assert/strict";

import type { Actor } from "@catalyst-v2/core/identity";
import { createExternalRegistrationService } from "@catalyst-v2/core/placements";
import type { Database } from "@catalyst-v2/db";
import { describe, it } from "vite-plus/test";

import { seedAdmin, withTestDatabase } from "./harness";

const actorFor = (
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

const seedExternalReviewQueue = async (db: Database) => {
  const { institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);
  const adminId = (
    await db.orm.public.User.where({ slug: "test-admin" }).firstOrThrow()
  ).id;

  const makeUser = async (
    slug: string,
    role: "adviser" | "student",
    extra: {
      archivedAt?: Date;
      banned?: boolean;
      status?: "active" | "banned";
    } = {}
  ) =>
    await db.orm.public.User.create({
      archivedAt: extra.archivedAt ?? null,
      banned: extra.banned ?? false,
      email: `${slug}@external-review.test`,
      givenName: "Test",
      institutionId: institution,
      name: slug,
      role,
      slug,
      status: extra.status ?? "active",
      surname: "User",
    });

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "2026-1-review",
    endDate: "2026-12-18",
    institutionId: institution,
    name: "2026-2027 Review Term",
    semester: "first",
    slug: "2026-1-review",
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

  const otherProgram = await db.orm.public.Program.create({
    abbreviation: "BSCS",
    institutionId: institution,
    name: "BS Computer Science",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "bscs",
    totalYearLevels: 4,
  });

  const makeSection = async (slug: string, identifier: string) =>
    await db.orm.public.Section.create({
      generatedName: `BSIT 3-${identifier}`,
      programId: program.id,
      sectionIdentifier: identifier,
      slug,
      termId: term.id,
      yearLevel: 3,
    });

  const sectionA = await makeSection("bsit-3a", "A");
  const sectionB = await makeSection("bsit-3b", "B");
  const sectionC = await makeSection("bsit-3c", "C");

  const makeAdviser = async (
    slug: string,
    extra: Parameters<typeof makeUser>[2] = {}
  ) => await makeUser(slug, "adviser", extra);

  const adviserA = await makeAdviser("adviser-a");
  const adviserB = await makeAdviser("adviser-b");
  const adviserC = await makeAdviser("adviser-c");
  const adviserD = await makeAdviser("adviser-d", { banned: true });
  const adviserE = await makeAdviser("adviser-e");

  const baseTime = new Date("2026-09-01T00:00:00.000Z").getTime();
  const at = (minutes: number) => new Date(baseTime + minutes * 60_000);

  const assign = async (input: {
    adviserId: bigint;
    createdAt: Date;
    programId?: bigint;
    sectionId: bigint | null;
    slug: string;
    status?: "active" | "revoked";
    yearLevel: number | null;
  }) => {
    const created = await db.orm.public.AdviserAssignment.create({
      adviserId: input.adviserId,
      assignedById: adminId,
      programId: input.programId ?? program.id,
      sectionId: input.sectionId,
      slug: input.slug,
      status: input.status ?? "active",
      termId: term.id,
      yearLevel: input.yearLevel,
    });

    await db.orm.public.AdviserAssignment.where({ id: created.id }).updateFirst(
      {
        createdAt: input.createdAt,
      }
    );
  };

  await assign({
    adviserId: adviserA.id,
    createdAt: at(0),
    sectionId: sectionA.id,
    slug: "a-section-a",
    yearLevel: 3,
  });
  await assign({
    adviserId: adviserA.id,
    createdAt: at(5),
    sectionId: null,
    slug: "a-generic",
    yearLevel: null,
  });
  await assign({
    adviserId: adviserB.id,
    createdAt: at(2),
    sectionId: sectionB.id,
    slug: "b-section-b",
    yearLevel: 3,
  });
  await assign({
    adviserId: adviserB.id,
    createdAt: at(1),
    sectionId: sectionC.id,
    slug: "b-section-c-old",
    yearLevel: 3,
  });
  await assign({
    adviserId: adviserB.id,
    createdAt: at(10),
    sectionId: sectionA.id,
    slug: "b-revoked-a",
    status: "revoked",
    yearLevel: 3,
  });
  await assign({
    adviserId: adviserD.id,
    createdAt: at(14),
    sectionId: sectionA.id,
    slug: "d-banned-a",
    yearLevel: 3,
  });
  await assign({
    adviserId: adviserE.id,
    createdAt: at(3),
    sectionId: sectionC.id,
    slug: "e-section-c-new",
    yearLevel: 3,
  });

  const company = await db.orm.public.Company.create({
    address: "Manila",
    contactEmail: "hr@external-review.test",
    contactPhone: "02-8123-4567",
    industry: "Technology",
    institutionId: institution,
    registeredName: "External Review Company",
    slug: "external-review-company",
    source: "employer_registered",
    status: "verified",
  });

  let requestIndex = 0;
  const makeRequest = async (input: {
    programId?: bigint;
    sectionId: bigint | null;
    supervisorName?: string;
  }) => {
    requestIndex += 1;
    const suffix = requestIndex;
    const student = await makeUser(`review-student-${suffix}`, "student");

    await db.orm.public.StudentProfile.create({
      studentId: String(30_000_000 + suffix),
      userId: student.id,
    });

    const enrollment = await db.orm.public.Enrollment.create({
      programId: input.programId ?? program.id,
      sectionId: input.sectionId,
      slug: `review-enrollment-${suffix}`,
      status: "enrolled",
      studentId: student.id,
      termId: term.id,
      yearLevel: 3,
    });

    const proof = await db.orm.public.File.create({
      mimeType: "application/pdf",
      originalFilename: `acceptance-${suffix}.pdf`,
      scanStatus: "clean",
      sizeBytes: 2048n,
      slug: `review-proof-${suffix}`,
      storageKey: `files/review-proof-${suffix}`,
      uploadedById: student.id,
    });

    const request = await db.orm.public.ExternalPlacementRequest.create({
      companyId: company.id,
      companyReviewStatus: "not_required",
      enrollmentId: enrollment.id,
      positionTitle: `External Intern ${suffix}`,
      proofOfAcceptanceFileId: proof.id,
      schedule: "Weekdays",
      slug: `external-review-${suffix}`,
      status: "submitted",
      studentId: student.id,
      submittedAt: new Date(),
      supervisorContact: "supervisor@external-review.test",
      supervisorName: input.supervisorName ?? `Supervisor ${suffix}`,
      workLocation: "Manila",
    });

    return { enrollment, proof, request, student };
  };

  const r1 = await makeRequest({ sectionId: sectionA.id });
  const r2 = await makeRequest({ sectionId: sectionB.id });
  const r3 = await makeRequest({ sectionId: null });
  const r4 = await makeRequest({ sectionId: sectionC.id });
  const r5 = await makeRequest({
    sectionId: sectionA.id,
    supervisorName: "",
  });
  const r6 = await makeRequest({
    programId: otherProgram.id,
    sectionId: null,
  });

  return {
    adviserA,
    adviserB,
    adviserC,
    adviserE,
    institutionId,
    r1,
    r2,
    r3,
    r4,
    r5,
    r6,
  };
};

describe("external placement review queue", () => {
  it("batches adviser scope resolution with the same scope, filter and field semantics", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedExternalReviewQueue(db);
      const service = createExternalRegistrationService();
      const reviewerOf = (user: { id: bigint; slug: string }) =>
        actorFor(user, "adviser", world.institutionId, "institution");

      const reviewsA = await run(service.reviews(reviewerOf(world.adviserA)));
      const reviewsB = await run(service.reviews(reviewerOf(world.adviserB)));
      const reviewsC = await run(service.reviews(reviewerOf(world.adviserC)));
      const reviewsE = await run(service.reviews(reviewerOf(world.adviserE)));

      assert.deepEqual(reviewsA.map((row) => row.slug).toSorted(), [
        world.r1.request.slug,
        world.r3.request.slug,
      ]);
      assert.deepEqual(
        reviewsB.map((row) => row.slug),
        [world.r2.request.slug]
      );
      assert.deepEqual(reviewsC, []);
      assert.deepEqual(
        reviewsE.map((row) => row.slug),
        [world.r4.request.slug]
      );

      const r1Row = reviewsA.find((row) => row.slug === world.r1.request.slug);
      assert.deepEqual(r1Row, {
        slug: world.r1.request.slug,
        student: world.r1.student.name,
        company: "External Review Company",
        positionTitle: "External Intern 1",
        supervisor: "Supervisor 1",
        contact: "supervisor@external-review.test",
        location: "Manila",
        schedule: "Weekdays",
        proof: "acceptance-1.pdf",
      });

      const evidence = await run(
        service.reviewProof(reviewerOf(world.adviserA), world.r1.request.slug)
      );
      assert.equal(evidence.fileName, world.r1.proof.originalFilename);
      assert.equal(evidence.storageKey, world.r1.proof.storageKey);

      assert.ok(reviewsA.every((row) => row.slug !== world.r5.request.slug));
      assert.ok(
        [reviewsA, reviewsB, reviewsE].every((rows) =>
          rows.every((row) => row.slug !== world.r6.request.slug)
        )
      );
    });
  });
});
