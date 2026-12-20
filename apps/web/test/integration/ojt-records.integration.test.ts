import type { Actor } from "@catalyst-v2/core/identity";
import {
  addDaysToDateOnly,
  deleteJournalEntry,
  deleteJournalNote,
  deleteWarDraft,
  listJournal,
  listNarrativeQueue,
  listWarQueue,
  listWarReports,
  manilaDateOnly,
  readJournalWorkspace,
  readPlacementProgress,
  readStudentOjtRecordDetail,
  readStudentOjtRecords,
  readStudentWarOverview,
  readStudentWarWeek,
  readTimeWorkspace,
  saveJournalEntry,
  saveJournalNote,
  saveTimeRecord,
  saveWarDraft,
  startOfWeekDateOnly,
  submitTimeRecord,
  voidTimeRecord,
} from "@catalyst-v2/core/ojt-records";
import type { Database } from "@catalyst-v2/db";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

interface BaseSeed {
  readonly adviser: Actor;
  readonly companyId: bigint;
  readonly institutionId: bigint;
  readonly institutionSlugId: string;
  readonly programId: bigint;
  readonly sectionId: bigint;
  readonly termId: bigint;
}

const seedBase = async (db: Database) => {
  const { actor: admin, institutionId } = await seedAdmin(db);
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
      contactEmail: "hr@records.test",
      contactPhone: "032-123-4567",
      industry: "Information Technology",
      institutionId: institution,
      registeredName: "Records Company",
      slug: "records-company",
      source: "employer_registered",
      status: "verified",
    },
  });

  const adviserUser = await db.user.create({
    data: {
      email: "adviser-records@test.local",
      givenName: "Ada",
      institutionId: institution,
      name: "Ada Adviser",
      role: "adviser",
      slug: "adviser-records",
      status: "active",
      surname: "Adviser",
    },
  });

  await db.adviserAssignment.create({
    data: {
      adviserId: adviserUser.id,
      assignedById: BigInt(admin.userId),
      programId: program.id,
      sectionId: section.id,
      slug: "assignment-records",
      termId: term.id,
    },
  });

  return {
    adviser: {
      assignmentId: adviserUser.slug,
      role: "adviser",
      scopeId: institutionId,
      scopeType: "institution",
      userId: String(adviserUser.id),
    },
    companyId: company.id,
    institutionId: institution,
    institutionSlugId: institutionId,
    programId: program.id,
    sectionId: section.id,
    termId: term.id,
  } satisfies BaseSeed;
};

const makeStudent = async (db: Database, base: BaseSeed) => {
  const user = await db.user.create({
    data: {
      email: "student-records@test.local",
      givenName: "Mika",
      institutionId: base.institutionId,
      name: "Mika Records",
      role: "student",
      slug: "student-records",
      status: "active",
      surname: "Records",
    },
  });

  await db.studentProfile.create({
    data: { studentId: "20260089", userId: user.id },
  });

  const enrollment = await db.enrollment.create({
    data: {
      programId: base.programId,
      sectionId: base.sectionId,
      slug: "enrollment-records",
      studentId: user.id,
      termId: base.termId,
      yearLevel: 3,
    },
  });

  return {
    actor: {
      assignmentId: user.slug,
      role: "student",
      scopeId: base.institutionSlugId,
      scopeType: "institution",
      userId: String(user.id),
    } satisfies Actor,
    enrollmentId: enrollment.id,
    id: user.id,
  };
};

const currentWeekStart = () =>
  startOfWeekDateOnly(manilaDateOnly(new Date()));

const makePlacement = async (
  db: Database,
  base: BaseSeed,
  student: { enrollmentId: bigint; id: bigint },
  input: { officialStartDate: string; slug: string }
) => {
  const adviser = await db.user.findUniqueOrThrow({
    where: { slug: "adviser-records" },
  });

  return await db.placement.create({
    data: {
      adviserId: adviser.id,
      companyId: base.companyId,
      confirmedAt: new Date(`${input.officialStartDate}T00:00:00.000Z`),
      enrollmentId: student.enrollmentId,
      officialStartDate: new Date(`${input.officialStartDate}T00:00:00.000Z`),
      positionTitle: "OJT Intern",
      programId: base.programId,
      requiredHoursSnapshot: 300,
      schedule: "Monday to Friday 8:00 AM to 5:00 PM",
      sectionId: base.sectionId,
      slug: input.slug,
      source: "internal",
      status: "active",
      studentId: student.id,
    },
  });
};

describe("OJT records through the ojt-records facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("saves journal notes and time records, and returns student OJT records", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);
      const weekStart = addDaysToDateOnly(currentWeekStart(), -7);
      const officialStart = addDaysToDateOnly(weekStart, -14);

      const placement = await makePlacement(db, base, student, {
        officialStartDate: officialStart,
        slug: "placement-records",
      });

      const savedNote = await run(
        saveJournalNote({
          actor: student.actor,
          body: "Reviewed the onboarding checklist with the supervisor.",
          entryDate: weekStart,
        })
      );

      const workspace = await run(
        readJournalWorkspace({
          actor: student.actor,
          date: weekStart,
          search: "onboarding",
        })
      );

      await run(
        deleteJournalNote({
          actor: student.actor,
          entryId: savedNote.entry.id,
        })
      );

      const savedLegacy = await run(
        saveJournalEntry({
          actor: student.actor,
          body: "Legacy journal note",
          entryDate: addDaysToDateOnly(weekStart, 1),
          entryId: null,
        })
      );

      const legacyList = await run(listJournal({ actor: student.actor }));

      await run(
        deleteJournalEntry({ actor: student.actor, entryId: savedLegacy.id })
      );

      const savedTime = await run(
        saveTimeRecord({
          actor: student.actor,
          breakMinutes: 0,
          endTime: "11:00",
          entryId: null,
          excessExplanation: null,
          intervals: [],
          mode: "simple",
          offScheduleExplanation: null,
          startTime: "09:00",
          workDate: weekStart,
        })
      );

      const submitted = await run(
        submitTimeRecord({
          actor: student.actor,
          slug: savedTime.records[0]?.slug ?? "",
        })
      );

      const draftTime = await run(
        saveTimeRecord({
          actor: student.actor,
          breakMinutes: 0,
          endTime: "11:00",
          entryId: null,
          excessExplanation: null,
          intervals: [],
          mode: "simple",
          offScheduleExplanation: null,
          startTime: "09:00",
          workDate: addDaysToDateOnly(weekStart, 1),
        })
      );

      const voided = await run(
        voidTimeRecord({
          actor: student.actor,
          slug: draftTime.records[0]?.slug ?? "",
        })
      );

      const timeWorkspace = await run(
        readTimeWorkspace({
          actor: student.actor,
          date: weekStart,
          week: weekStart,
        })
      );

      const records = await run(readStudentOjtRecords({ actor: student.actor }));

      const detail = await run(
        readStudentOjtRecordDetail({
          actor: student.actor,
          placementSlug: placement.slug,
        })
      );

      expect({
        deletedLegacy: legacyList[0]?.body,
        detailPlacement: detail.placement.slug,
        legacySaved: savedLegacy.body,
        records: records.placements.map((row) => row.slug),
        submittedStatus: submitted.status,
        timeWorkspace:
          timeWorkspace.kind === "ready"
            ? {
                kind: timeWorkspace.kind,
                selectedStatus: timeWorkspace.selectedRecord?.status,
                selectedSlug: timeWorkspace.selectedRecord?.slug,
              }
            : { kind: timeWorkspace.kind },
        voidedStatus: voided.status,
        workspace:
          workspace.kind === "ready"
            ? {
                entries: workspace.entries.map((entry) => entry.body),
                kind: workspace.kind,
              }
            : { kind: workspace.kind },
      }).toStrictEqual({
        deletedLegacy: "Legacy journal note",
        detailPlacement: "placement-records",
        legacySaved: "Legacy journal note",
        records: ["placement-records"],
        submittedStatus: "submitted",
        timeWorkspace: {
          kind: "ready",
          selectedStatus: "submitted",
          selectedSlug: savedTime.records[0]?.slug,
        },
        voidedStatus: "voided",
        workspace: {
          entries: ["Reviewed the onboarding checklist with the supervisor."],
          kind: "ready",
        },
      });
    });
  });

  it("builds weekly report drafts and reads narrative and adviser queues", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);
      const weekStart = addDaysToDateOnly(currentWeekStart(), -7);
      const officialStart = addDaysToDateOnly(weekStart, -21);

      const placement = await makePlacement(db, base, student, {
        officialStartDate: officialStart,
        slug: "placement-war",
      });

      const saved = await run(
        saveWarDraft({
          actor: student.actor,
          days: [
            {
              accomplishments: "Built the onboarding flow.",
              netMinutes: 120,
              ranges: [{ endMinute: 660, startMinute: 540 }],
              workDate: weekStart,
            },
          ],
          department: "IT",
          supervisorContact: "supervisor@records.test",
          supervisorName: "Sam Supervisor",
          weekStart,
        })
      );

      const reports = await run(listWarReports({ actor: student.actor }));

      const week = await run(
        readStudentWarWeek({
          actor: student.actor,
          copyJournalSlug: null,
          week: weekStart,
        })
      );

      const overview = await run(
        readStudentWarOverview({ actor: student.actor })
      );

      const progress = await run(
        readPlacementProgress({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const narratives = await run(
        listNarrativeQueue({ actor: base.adviser })
      );

      const warQueue = await run(listWarQueue({ actor: base.adviser }));

      const deleted = await run(
        deleteWarDraft({ actor: student.actor, weekStart })
      );

      const afterDelete = await run(
        listWarReports({ actor: student.actor })
      );

      expect({
        deleted,
        narratives: narratives.length,
        overview:
          overview.kind === "ready"
            ? {
                kind: overview.kind,
                weeks: overview.weeks
                  .filter((row) => row.weekStart === weekStart)
                  .map((row) => ({
                    totalMinutes: row.totalMinutes,
                    weekStart: row.weekStart,
                  })),
              }
            : { kind: overview.kind },
        progress: {
          narrativeGate: progress.narrativeGate.open,
          placementId: progress.placementId,
          targetMinutes: progress.hours.targetMinutes,
        },
        reportsAfterDelete: afterDelete.length,
        reports: reports.map((row) => ({
          weekStart: row.weekStart,
          weeklyMinutes: row.weeklyMinutes,
        })),
        saved: {
          days: saved.days.length,
          weekStart: saved.weekStart,
          weeklyMinutes: saved.weeklyMinutes,
        },
        warQueue: warQueue.length,
        week:
          week.kind === "ready"
            ? {
                kind: week.kind,
                status: week.status,
                totalMinutes: week.totalMinutes,
                workedDays: week.workedDays,
              }
            : { kind: week.kind },
      }).toStrictEqual({
        deleted: { placementId: "placement-war" },
        narratives: 0,
        overview: {
          kind: "ready",
          weeks: [{ totalMinutes: 120, weekStart }],
        },
        progress: {
          narrativeGate: false,
          placementId: "placement-war",
          targetMinutes: 18_000,
        },
        reportsAfterDelete: 0,
        reports: [
          {
            weekStart: new Date(weekStart).toISOString(),
            weeklyMinutes: 120,
          },
        ],
        saved: {
          days: 1,
          weekStart: new Date(weekStart).toISOString(),
          weeklyMinutes: 120,
        },
        warQueue: 0,
        week: {
          kind: "ready",
          status: "draft",
          totalMinutes: 120,
          workedDays: 1,
        },
      });
    });
  });
});
