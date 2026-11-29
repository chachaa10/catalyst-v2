import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import { appendAuditRow } from "../src/modules/audit/audit.public";
import {
  decideWar,
  submitSignedWar,
} from "../src/modules/placements/placements.public";
import {
  decideDataRequest,
  exportReport,
  listArchive,
  listDataRequests,
  listOwnDataRequests,
  listReportSummaries,
  readAdminHome,
  readArchiveRecord,
  readOjtAggregate,
  readReport,
  reportExportRowLimit,
  runRetention,
  submitDataRequest,
} from "../src/modules/reporting/reporting.public";
import { withTestDatabase } from "./harness/database";
import { seedMinimum, uniqueSlug } from "./harness/fixtures";
import { seedReporting, seedSecondProgram } from "./harness/reporting-fixtures";
import { seedDocument, seedLivePlacement } from "./harness/workflow-fixtures";

const now = new Date("2026-11-20T09:00:00.000Z");

const outcomeCode = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

describe("reporting module", () => {
  it("holds the twelve student progress columns and the hours", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedReporting(db, await seedMinimum(db));

      const report = await run(
        readReport({
          actor: seed.adminActor,
          filter: {},
          slug: "student-progress",
        })
      );

      expect(report.definition.columns.map((column) => column.key)).toEqual([
        "studentId",
        "studentName",
        "program",
        "sectionCourse",
        "company",
        "startsAt",
        "endsAt",
        "approvedHours",
        "courseHours",
        "remainingHours",
        "evaluationSummary",
        "completionStatus",
      ]);
      expect(report.rowCount).toBe(2);
      expect(report.rows[0]).toMatchObject({
        approvedHours: 60,
        completionStatus: "pending",
        courseHours: 300,
        evaluationSummary: "Pending",
        remainingHours: 240,
        studentId: "12345678",
      });
      expect(report.updatedAt).not.toBeNull();
    }));

  it("holds the company engagement columns and the counts", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedReporting(db, await seedMinimum(db));

      const report = await run(
        readReport({
          actor: seed.adminActor,
          filter: {},
          slug: "company-engagement",
        })
      );

      expect(report.definition.columns.map((column) => column.key)).toEqual([
        "company",
        "accreditationStatus",
        "moaEndsAt",
        "activePostings",
        "applications",
        "offers",
        "placements",
        "completedStudents",
      ]);
      expect(report.rowCount).toBe(1);
      // The company holds two published postings, one per application.
      expect(report.rows[0]).toMatchObject({
        accreditationStatus: "pending",
        activePostings: 2,
        applications: 2,
        offers: 0,
        placements: 2,
        completedStudents: 1,
      });
    }));

  it("holds the adviser workload columns and the queue", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedReporting(db, await seedMinimum(db));

      const report = await run(
        readReport({
          actor: seed.adminActor,
          filter: {},
          slug: "adviser-workload",
        })
      );

      expect(report.definition.columns.map((column) => column.key)).toEqual([
        "adviser",
        "sectionCourse",
        "students",
        "pendingReports",
        "oldestPendingReport",
        "pendingEvaluations",
        "completedPlacements",
      ]);
      expect(report.rows[0]).toMatchObject({
        adviser: "Ada Adviser",
        completedPlacements: 1,
        pendingEvaluations: 1,
        pendingReports: 1,
        students: 1,
      });
      expect(report.rows[0]?.oldestPendingReport).not.toBeNull();
    }));

  it("holds the compliance columns and the assigned auditor", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedReporting(db, await seedMinimum(db));
      await db.verificationCase.create({
        data: {
          auditorId: seed.auditorActor.userId,
          companyId: seed.companyId,
          programId: seed.programId,
          status: "submitted",
          termId: seed.termId,
        },
      });

      const report = await run(
        readReport({
          actor: seed.adminActor,
          filter: {},
          slug: "accreditation-compliance",
        })
      );

      expect(report.definition.columns.map((column) => column.key)).toEqual([
        "company",
        "program",
        "term",
        "caseStatus",
        "auditor",
        "moaEndsAt",
        "accreditationEndsAt",
        "postingCount",
      ]);
      expect(report.rowCount).toBe(1);
      // Both postings sit in the case program and term.
      expect(report.rows[0]).toMatchObject({
        auditor: "Ada Auditor",
        caseStatus: "submitted",
        postingCount: 2,
        program: "BSCE",
      });
    }));

  it("shows the counts, the completion rate, and the reasoned actions", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedReporting(db, await seedMinimum(db));
      await db.$transaction(async (tx) => {
        await appendAuditRow(tx, {
          action: "placement.end",
          actorId: seed.adminActor.userId,
          actorRole: "admin",
          outcome: "done",
          reason: "The company closed the site.",
          targetId: seed.placementId,
          targetType: "placement",
        });
      });

      const report = await run(
        readReport({ actor: seed.adminActor, filter: {}, slug: "admin-global" })
      );

      expect(report.kind).toBe("summary");
      const summary = report.rows.find(
        (row) => row.label === "Completion rate (%)"
      );
      expect(summary?.value).toBe(50);
      const overrides = report.rows.find(
        (row) => row.label === "Open overrides"
      );
      expect(overrides?.value).toBe(1);
      expect(report.rowCount).toBe(2);
    }));

  it("lists the five reports with the row count and the last update", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedReporting(db, await seedMinimum(db));

      const summaries = await run(
        listReportSummaries({ actor: seed.adminActor, filter: {} })
      );

      expect(summaries).toHaveLength(5);
      expect(summaries.map((summary) => summary.slug)).toEqual([
        "student-progress",
        "company-engagement",
        "adviser-workload",
        "accreditation-compliance",
        "admin-global",
      ]);
      const progress = summaries.find(
        (summary) => summary.slug === "student-progress"
      );
      expect(progress?.rowCount).toBe(2);
      expect(progress?.updatedAt).not.toBeNull();
    }));

  it("exports the current filter and quotes the student ID", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedReporting(db, await seedMinimum(db));
      const otherProgram = await seedSecondProgram(db, seed.institutionId);

      const filtered = await run(
        exportReport({
          actor: seed.adminActor,
          filter: { programId: seed.programId },
          now,
          slug: "student-progress",
        })
      );
      const lines = filtered.csv.split("\n");
      expect(lines[0]).toContain("Student ID");
      expect(lines[1]?.startsWith('"12345678"')).toBe(true);
      expect(filtered.rowCount).toBe(2);
      expect(lines).toHaveLength(3);

      const empty = await run(
        exportReport({
          actor: seed.adminActor,
          filter: { programId: otherProgram },
          now,
          slug: "student-progress",
        })
      );
      expect(empty.rowCount).toBe(0);
      expect(empty.csv.split("\n")).toHaveLength(1);
    }));

  it("caps the export at 50,000 rows", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedReporting(db, await seedMinimum(db));

      expect(reportExportRowLimit).toBe(50_000);
      const capped = await run(
        exportReport({
          actor: seed.adminActor,
          filter: { programId: seed.programId },
          now,
          rowLimit: 1,
          slug: "student-progress",
        })
      );

      expect(capped.rowCount).toBe(2);
      expect(capped.truncated).toBe(true);
      expect(capped.csv.split("\n")).toHaveLength(2);
    }));

  it("shows the live home counts and the filtered links", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedReporting(db, await seedMinimum(db));
      await db.company.create({
        data: {
          slug: uniqueSlug("company"),
          address: "9 Mabini Street",
          contactEmail: "new@test.local",
          contactName: "New Company",
          createdById: seed.adminActor.userId,
          industry: "Food",
          name: "New Company",
          status: "pending",
        },
      });
      await db.verificationCase.create({
        data: {
          companyId: seed.companyId,
          programId: seed.programId,
          status: "submitted",
          termId: seed.termId,
        },
      });
      await db.dataSubjectRequest.create({
        data: {
          details: "I need a copy of my record.",
          profileId: seed.profileId,
          type: "access",
        },
      });
      await db.notification.create({
        data: {
          error: "bad address",
          payload: { variables: { studentId: "12345678" } },
          recipientEmail: "admin@test.local",
          status: "failed",
          template: "admin_data_request",
          userId: seed.adminActor.userId,
        },
      });
      await db.$transaction(async (tx) => {
        await appendAuditRow(tx, {
          action: "placement.end",
          actorId: seed.adminActor.userId,
          actorRole: "admin",
          outcome: "done",
          targetId: seed.placementId,
          targetType: "placement",
        });
      });

      const home = await run(readAdminHome({ actor: seed.adminActor, now }));

      expect(home.term?.state).toBe("active");
      expect(home.counts.pendingCompanies).toBe(1);
      expect(home.counts.verificationCases).toBe(1);
      expect(home.counts.dataRequests).toBe(1);
      expect(home.counts.placementsNearEnd).toBe(1);
      expect(home.counts.openOverrides).toBe(1);
      expect(home.counts.failedNotices).toBe(1);
      expect(home.failedNotices).toHaveLength(1);
      expect(
        home.cards.find((card) => card.key === "data-requests")?.href
      ).toBe("/admin/data-requests?status=submitted");
      expect(
        home.cards.find((card) => card.key === "open-overrides")?.href
      ).toBe("/admin/audit?action=override");
      expect(home.cards).toHaveLength(6);
    }));

  it("lists the archive by type and opens a record read-only", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedReporting(db, await seedMinimum(db));
      await db.term.update({
        data: { archivedAt: now },
        where: { id: seed.termId },
      });
      await db.section.update({
        data: { archivedAt: now },
        where: { id: seed.sectionId },
      });
      await db.placement.update({
        data: { archivedAt: now },
        where: { id: seed.placementId },
      });

      const page = await run(
        listArchive({
          actor: seed.adminActor,
          filter: { type: "all" },
        })
      );

      expect(page.rowCount).toBeGreaterThanOrEqual(3);
      const placementRow = page.rows.find((row) => row.id === seed.placementId);
      expect(placementRow?.type).toBe("placement");

      const record = await run(
        readArchiveRecord({
          actor: seed.adminActor,
          id: seed.placementId,
          type: "placement",
        })
      );
      expect(record.title).toContain("Ana Cruz");
      expect(record.fields.map((field) => field.label)).toContain("Student");
      expect(record.children.map((child) => child.label)).toContain(
        "Documents"
      );
      expect(record.fields.map((field) => field.label)).not.toContain(
        "Restore"
      );
    }));

  it("archives a placement with its records one year after the end", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedReporting(db, await seedMinimum(db));
      const oldEnd = new Date("2024-01-31T00:00:00.000Z");
      await db.placement.update({
        data: { endsAt: oldEnd, status: "completed" },
        where: { id: seed.secondPlacementId },
      });
      const reportDocument = await db.document.create({
        data: {
          declaredType: "application/pdf",
          fileName: "old-report.pdf",
          ownerId: seed.secondPlacementId,
          ownerType: "placement",
          sizeBytes: 100,
          storageKey: `storage-old-${Math.random().toString(36).slice(2, 8)}`,
          type: "weekly_report",
          uploadedById: seed.adminActor.userId,
        },
      });
      await db.weeklyReport.create({
        data: {
          approvedHours: 20,
          documentId: reportDocument.id,
          placementId: seed.secondPlacementId,
          status: "approved",
          weekEnd: new Date("2024-01-13T00:00:00.000Z"),
          weekStart: new Date("2024-01-07T00:00:00.000Z"),
        },
      });
      await db.term.create({
        data: {
          code: "2024",
          endsAt: new Date("2024-12-31T00:00:00.000Z"),
          id: "closed-term-2024",
          institutionId: seed.institutionId,
          name: "AY 2024-2025",
          startsAt: new Date("2024-08-01T00:00:00.000Z"),
          state: "closed",
        },
      });
      await db.auditEvent.create({
        data: {
          action: "term.state",
          actorId: seed.adminActor.userId,
          actorRole: "admin",
          createdAt: new Date("2025-01-01T00:00:00.000Z"),
          outcome: "done",
          targetId: seed.termId,
          targetType: "term",
        },
      });

      const result = await run(runRetention({ now }));

      expect(result.placements).toBe(1);
      const placement = await db.placement.findUnique({
        where: { id: seed.secondPlacementId },
      });
      expect(placement?.archivedAt).not.toBeNull();
      const documents = await db.document.findMany({
        where: { id: reportDocument.id },
      });
      expect(documents[0]?.archivedAt).not.toBeNull();
      expect(result.auditRows).toBe(1);
      expect(result.auditCutoff).toBe("2025-12-31T00:00:00.000Z");
    }));

  it("drops the unused archive copy table", () =>
    withTestDatabase(async ({ db }) => {
      // Prisma cannot deserialize a regclass column, so the lookup reads text.
      const rows = await db.$queryRawUnsafe<{ name: string | null }[]>(
        "SELECT to_regclass('archive_record')::text AS name"
      );
      expect(rows[0]?.name).toBeNull();
    }));

  it("submits a data request in the submitted state and tells the admin", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedReporting(db, await seedMinimum(db));

      const request = await run(
        submitDataRequest({
          actor: seed.studentActor,
          details: "I need a copy of my student record.",
          now,
          type: "access",
        })
      );

      expect(request.status).toBe("submitted");
      const audit = await db.auditEvent.findMany({
        where: { targetId: request.id },
      });
      expect(audit[0]?.action).toBe("data_request.submit");
      const events = await db.outboxEvent.findMany({
        where: { type: "notification.send" },
      });
      expect(events).toHaveLength(1);
    }));

  it("approves and rejects a data request with a reason and the action", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedReporting(db, await seedMinimum(db));
      const approved = await run(
        submitDataRequest({
          actor: seed.studentActor,
          details: "I need a copy of my student record.",
          now,
          type: "access",
        })
      );

      const decided = await run(
        decideDataRequest({
          actionTaken: "Sent a copy of the record.",
          actor: seed.adminActor,
          decision: "approved",
          id: approved.id,
          now,
          reason: "The student owns the record.",
        })
      );
      expect(decided.status).toBe("approved");
      expect(decided.decision).toBe("The student owns the record.");
      expect(decided.actionTaken).toBe("Sent a copy of the record.");
      const audit = await db.auditEvent.findMany({
        where: { action: "data_request.decide", targetId: approved.id },
      });
      expect(audit[0]?.reason).toBe("The student owns the record.");
      expect(audit[0]?.metadata).toMatchObject({
        actionTaken: "Sent a copy of the record.",
      });

      const rejected = await run(
        submitDataRequest({
          actor: seed.studentActor,
          details: "Delete my record, please.",
          now,
          type: "deletion",
        })
      );
      const refused = await run(
        decideDataRequest({
          actionTaken: "Told the student the record stays.",
          actor: seed.adminActor,
          decision: "rejected",
          id: rejected.id,
          now,
          reason: "The school must keep the record.",
        })
      );
      expect(refused.status).toBe("rejected");

      const shortReason = await run(
        outcomeCode(
          decideDataRequest({
            actionTaken: "Told the student.",
            actor: seed.adminActor,
            decision: "approved",
            id: rejected.id,
            now,
            reason: "short",
          })
        )
      );
      expect(shortReason).toBe("VALIDATION");
    }));

  it("shows the request age in school days and the overdue flag", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedReporting(db, await seedMinimum(db));
      await db.holiday.create({
        data: {
          date: new Date("2026-11-18T00:00:00.000Z"),
          name: "Foundation Day",
          termId: seed.termId,
        },
      });
      const request = await db.dataSubjectRequest.create({
        data: {
          createdAt: new Date("2026-11-16T00:00:00.000Z"),
          details: "I need a copy of my record.",
          profileId: seed.profileId,
          type: "access",
        },
      });

      const rows = await run(listDataRequests({ actor: seed.adminActor, now }));
      const row = rows.find((item) => item.id === request.id);
      expect(row?.ageSchoolDays).toBe(3);
      expect(row?.overdue).toBe(false);

      const old = await db.dataSubjectRequest.create({
        data: {
          createdAt: new Date("2026-10-01T00:00:00.000Z"),
          details: "I need a copy of my record.",
          profileId: seed.profileId,
          type: "access",
        },
      });
      const overdue = await run(
        listDataRequests({ actor: seed.adminActor, now })
      );
      expect(overdue.find((item) => item.id === old.id)?.overdue).toBe(true);

      const own = await run(
        listOwnDataRequests({ actor: seed.studentActor, now })
      );
      expect(own).toHaveLength(2);
    }));
});

describe("admin OJT aggregate", () => {
  it("shows totals by program and term without a student row", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const signed = await seedDocument(db, {
        fileName: "war.pdf",
        ownerId: seed.placementId,
        ownerType: "placement",
        type: "weekly_report",
        uploadedById: seed.student.userId,
      });
      const war = await run(
        submitSignedWar({
          actor: seed.student,
          contentSha256: "f".repeat(64),
          documentId: signed.id,
          weekStart: "2026-11-02T00:00:00.000Z",
        })
      );
      await run(
        decideWar({
          actor: seed.adviserActor,
          decision: "record",
          recordedMinutes: 600,
          submissionId: war.id,
        })
      );

      const aggregate = await run(readOjtAggregate({ actor: seed.adminActor }));

      expect(aggregate.totals).toEqual({
        active: 1,
        completed: 0,
        ended: 0,
        placements: 1,
        recordedMinutes: 600,
      });
      expect(aggregate.byProgram).toHaveLength(1);
      expect(aggregate.byProgram[0]?.targetMinutes).toBe(600);
      expect(aggregate.byTerm[0]?.termId).toBe(seed.termId);
      expect(Object.keys(aggregate.totals)).not.toContain("studentName");
    }));

  it("keeps an adviser out of the aggregate", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);

      const outcome = await run(
        readOjtAggregate({ actor: seed.adviserActor }).pipe(
          Effect.match({
            onFailure: (error) => error.code,
            onSuccess: () => "done",
          })
        )
      );

      expect(outcome).toBe("FORBIDDEN");
    }));
});
