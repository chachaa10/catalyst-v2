import { listAudit } from "@catalyst-v2/core/academics";
import type { Actor } from "@catalyst-v2/core/identity";
import { listSavedSearches } from "@catalyst-v2/core/internships";
import {
  addDaysToDateOnly,
  manilaDateOnly,
  readStudentWarWeek,
  startOfWeekDateOnly,
} from "@catalyst-v2/core/ojt-records";
import { createExternalRegistrationService } from "@catalyst-v2/core/placements";
import { listArchive } from "@catalyst-v2/core/reporting";
import { listOwnRequests } from "@catalyst-v2/core/requests";
import { readStudentProfile } from "@catalyst-v2/core/students";
import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const studentActorFor = (
  institutionId: string,
  user: { id: bigint; slug: string }
) =>
  ({
    assignmentId: user.slug,
    role: "student",
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(user.id),
  }) satisfies Actor;

const seedStudent = async (
  db: Database,
  institutionId: bigint,
  input: { email: string; slug: string; studentCode: string }
) => {
  const user = await db.user.create({
    data: {
      email: input.email,
      givenName: "Sofia",
      institutionId,
      name: "Sofia Student",
      role: "student",
      slug: input.slug,
      status: "active",
      surname: "Student",
    },
  });

  await db.studentProfile.create({
    data: { studentId: input.studentCode, userId: user.id },
  });

  return user;
};

describe("schema decode batches persistence", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("maps a malformed academics audit row to a typed database error", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      await db.auditLog.create({
        data: {
          action: "term.update",
          actorId: BigInt(actor.userId),
          actorRole: "admin",
          entitySlug: "target-term",
          entityType: "academic_term",
          newValues: ["broken"],
        },
      });

      const failure = await run(
        Effect.match(
          listAudit({
            actor,
            targetId: "target-term",
            targetType: "academic_term",
          }),
          {
            onFailure: (error) => error,
            onSuccess: () => null,
          }
        )
      );

      expect(failure).toMatchObject({
        _tag: "AcademicsDatabaseError",
        reason: "read_audit",
        transient: true,
      });
    });
  });

  it("maps a malformed placement registration audit row to a typed database error", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const institution = BigInt(institutionId);

      const student = await seedStudent(db, institution, {
        email: "student-external@test.local",
        slug: "student-external",
        studentCode: "20260001",
      });

      const actor = studentActorFor(institutionId, student);

      const company = await db.company.create({
        data: {
          address: "Cebu City",
          contactEmail: "hr@external.test",
          contactPhone: "032-123-4567",
          industry: "Information Technology",
          institutionId: institution,
          registeredName: "External Co",
          slug: "external-co",
          source: "employer_registered",
          status: "verified",
        },
      });

      const file = await db.file.create({
        data: {
          mimeType: "application/pdf",
          originalFilename: "acceptance.pdf",
          sizeBytes: 1024n,
          slug: "acceptance-file",
          storageKey: "test/acceptance.pdf",
          uploadedById: student.id,
        },
      });

      const request = await db.externalPlacementRequest.create({
        data: {
          companyId: company.id,
          positionTitle: "OJT Developer",
          proofOfAcceptanceFileId: file.id,
          slug: "external-request",
          status: "submitted",
          studentId: student.id,
        },
      });

      await db.auditLog.create({
        data: {
          action: "external.draft.create",
          actorId: student.id,
          actorRole: "student",
          entitySlug: request.slug,
          entityType: "external_placement_request",
          newValues: ["broken"],
        },
      });

      const service = createExternalRegistrationService();

      const failure = await run(
        Effect.match(service.getDetail({ actor, requestId: request.slug }), {
          onFailure: (error) => error,
          onSuccess: () => null,
        })
      );

      expect(failure).toMatchObject({
        _tag: "PlacementDatabaseError",
        reason: "read_registration_request",
        transient: true,
      });
    });
  });

  it("maps a malformed war report audit row to a typed database error", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const institution = BigInt(institutionId);

      const student = await seedStudent(db, institution, {
        email: "student-war@test.local",
        slug: "student-war",
        studentCode: "20260002",
      });

      const actor = studentActorFor(institutionId, student);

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
          contactEmail: "hr@war.test",
          contactPhone: "032-123-4567",
          industry: "Information Technology",
          institutionId: institution,
          registeredName: "War Co",
          slug: "war-co",
          source: "employer_registered",
          status: "verified",
        },
      });

      const enrollment = await db.enrollment.create({
        data: {
          programId: program.id,
          sectionId: section.id,
          slug: "enrollment-war",
          studentId: student.id,
          termId: term.id,
          yearLevel: 3,
        },
      });

      const weekStart = startOfWeekDateOnly(manilaDateOnly(new Date()));
      const weekStartDate = new Date(`${weekStart}T00:00:00.000Z`);

      const weekEndDate = new Date(
        `${addDaysToDateOnly(weekStart, 6)}T00:00:00.000Z`
      );

      const placement = await db.placement.create({
        data: {
          companyId: company.id,
          confirmedAt: weekStartDate,
          enrollmentId: enrollment.id,
          officialStartDate: weekStartDate,
          positionTitle: "OJT Developer",
          programId: program.id,
          requiredHoursSnapshot: 300,
          sectionId: section.id,
          slug: "placement-war",
          source: "internal",
          status: "active",
          studentId: student.id,
        },
      });

      const report = await db.weeklyReport.create({
        data: {
          placementId: placement.id,
          slug: "war-report-1",
          status: "submitted",
          studentId: student.id,
          summary: "Week summary",
          weekEndDate,
          weekStartDate,
        },
      });

      await db.auditLog.create({
        data: {
          action: "weekly_report.submit",
          actorId: student.id,
          actorRole: "student",
          entitySlug: report.slug,
          entityType: "weekly_report",
          newValues: ["broken"],
        },
      });

      const failure = await run(
        Effect.match(
          readStudentWarWeek({
            actor,
            copyJournalSlug: null,
            week: weekStart,
          }),
          {
            onFailure: (error) => error,
            onSuccess: () => null,
          }
        )
      );

      expect(failure).toMatchObject({
        _tag: "OjtRecordsDatabaseError",
        reason: "read_report_history",
        transient: true,
      });
    });
  });

  it("maps a malformed student correction row to a typed database error", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);

      const student = await seedStudent(db, BigInt(institutionId), {
        email: "student-profile@test.local",
        slug: "student-profile",
        studentCode: "20260003",
      });

      const actor = studentActorFor(institutionId, student);

      await db.accountCorrectionRequest.create({
        data: {
          previousValues: ["broken"],
          proposedChanges: {},
          reason: "Fix name",
          recordVersion: 1,
          requesterId: student.id,
          slug: "correction-broken",
          status: "pending",
          targetUserId: student.id,
        },
      });

      const failure = await run(
        Effect.match(readStudentProfile({ actor }), {
          onFailure: (error) => error,
          onSuccess: () => null,
        })
      );

      expect(failure).toMatchObject({
        _tag: "StudentDatabaseError",
        reason: "could_not_load_your_profile",
        transient: true,
      });
    });
  });

  it("maps a malformed saved search row to a typed database error", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);

      const student = await seedStudent(db, BigInt(institutionId), {
        email: "student-search@test.local",
        slug: "student-search",
        studentCode: "20260004",
      });

      const actor = studentActorFor(institutionId, student);

      await db.studentSavedSearch.create({
        data: {
          filters: ["broken"],
          name: "Broken search",
          studentId: student.id,
        },
      });

      const failure = await run(
        Effect.match(listSavedSearches({ actor }), {
          onFailure: (error) => error,
          onSuccess: () => null,
        })
      );

      expect(failure).toMatchObject({
        _tag: "InternshipDatabaseError",
        reason: "could_not_read_your_saved_searches",
        transient: true,
      });
    });
  });

  it("maps a malformed reporting audit row to a typed database error", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      await db.auditLog.create({
        data: {
          action: "term.update",
          actorId: BigInt(actor.userId),
          actorRole: "admin",
          entityType: "academic_term",
          newValues: ["broken"],
        },
      });

      const failure = await run(
        Effect.match(
          listArchive({
            actor,
            filter: { from: null, to: null, type: "audit" },
          }),
          {
            onFailure: (error) => error,
            onSuccess: () => null,
          }
        )
      );

      expect(failure).toMatchObject({
        _tag: "ReportingDatabaseError",
        reason: "could_not_read_the_archive",
        transient: true,
      });
    });
  });

  it("maps a malformed request correction row to a typed database error", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);

      const student = await seedStudent(db, BigInt(institutionId), {
        email: "student-request@test.local",
        slug: "student-request",
        studentCode: "20260005",
      });

      const actor = studentActorFor(institutionId, student);

      await db.accountCorrectionRequest.create({
        data: {
          previousValues: ["broken"],
          proposedChanges: {},
          reason: "Fix name",
          recordVersion: 1,
          requesterId: student.id,
          slug: "correction-request-broken",
          status: "pending",
          targetUserId: student.id,
        },
      });

      const failure = await run(
        Effect.match(listOwnRequests({ actor, kind: null, status: null }), {
          onFailure: (error) => error,
          onSuccess: () => null,
        })
      );

      expect(failure).toMatchObject({
        _tag: "RequestDatabaseError",
        reason: "could_not_read_your_requests",
        transient: true,
      });
    });
  });
});
