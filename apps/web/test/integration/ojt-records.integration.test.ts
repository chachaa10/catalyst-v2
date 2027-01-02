import { createHash } from "node:crypto";

import { FileStorage, fileStorageError } from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  OjtRecordsConflictError,
  OjtRecordsValidationError,
  addDaysToDateOnly,
  decideNarrativeReport,
  decideWar,
  deleteJournalEntry,
  deleteJournalNote,
  deleteWarDraft,
  downloadNarrativeDocuments,
  listNarrativeDocuments,
  listJournal,
  listNarrativeQueue,
  readNarrativeWorkspace,
  readNarrativeReview,
  openNarrativeVersion,
  reviewNarrative,
  saveNarrativeDraft,
  submitNarrativeReport,
  listWarQueue,
  listWarReports,
  manilaDateOnly,
  openPefForm,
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
  submitSignedWar,
  submitTimeRecord,
  voidTimeRecord,
} from "@catalyst-v2/core/ojt-records";
import type { Database } from "@catalyst-v2/db";
import { Effect, Layer } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const forbidden = {
  code: "FORBIDDEN",
  message: "You do not have permission for this action.",
};

const hasRecordedMinutes = (
  value: unknown
): value is { recordedMinutes?: number } =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  "recordedMinutes" in value &&
  typeof value.recordedMinutes === "number";

const hasNoticeMinutes = (
  value: unknown
): value is { variables?: { minutes?: string } } => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  if (!("variables" in value)) {
    return false;
  }

  const { variables } = value;

  return (
    typeof variables === "object" &&
    variables !== null &&
    !Array.isArray(variables) &&
    "minutes" in variables &&
    typeof variables.minutes === "string"
  );
};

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
    contactEmail: "hr@records.test",
    contactPhone: "032-123-4567",
    industry: "Information Technology",
    institutionId: institution,
    registeredName: "Records Company",
    slug: "records-company",
    source: "employer_registered",
    status: "verified",
  });

  const adviserUser = await db.orm.public.User.create({
    email: "adviser-records@test.local",
    givenName: "Ada",
    institutionId: institution,
    name: "Ada Adviser",
    role: "adviser",
    slug: "adviser-records",
    status: "active",
    surname: "Adviser",
  });

  await db.orm.public.AdviserAssignment.create({
    adviserId: adviserUser.id,
    assignedById: BigInt(admin.userId),
    programId: program.id,
    sectionId: section.id,
    slug: "assignment-records",
    termId: term.id,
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

interface StudentSeedOptions {
  readonly email?: string;
  readonly enrollmentSlug?: string;
  readonly slug?: string;
  readonly studentCode?: string;
}

const makeStudent = async (
  db: Database,
  base: BaseSeed,
  options: StudentSeedOptions = {}
) => {
  const user = await db.orm.public.User.create({
    email: options.email ?? "student-records@test.local",
    givenName: "Mika",
    institutionId: base.institutionId,
    name: "Mika Records",
    role: "student",
    slug: options.slug ?? "student-records",
    status: "active",
    surname: "Records",
  });

  await db.orm.public.StudentProfile.create({
    studentId: options.studentCode ?? "20260089",
    userId: user.id,
  });

  const enrollment = await db.orm.public.Enrollment.create({
    programId: base.programId,
    sectionId: base.sectionId,
    slug: options.enrollmentSlug ?? "enrollment-records",
    studentId: user.id,
    termId: base.termId,
    yearLevel: 3,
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

const currentWeekStart = () => startOfWeekDateOnly(manilaDateOnly(new Date()));

const makePlacement = async (
  db: Database,
  base: BaseSeed,
  student: { enrollmentId: bigint; id: bigint },
  input: { officialStartDate: string; slug: string }
) => {
  const adviser = await db.orm.public.User.where({
    slug: "adviser-records",
  }).firstOrThrow();

  const placement = await db.orm.public.Placement.create({
    adviserId: adviser.id,
    companyId: base.companyId,
    confirmedAt: new Date(`${input.officialStartDate}T00:00:00.000Z`),
    enrollmentId: student.enrollmentId,
    officialStartDate: new Date(`${input.officialStartDate}T00:00:00.000Z`)
      .toISOString()
      .slice(0, 10),
    positionTitle: "OJT Intern",
    programId: base.programId,
    requiredHoursSnapshot: 300,
    schedule: "Monday to Friday 8:00 AM to 5:00 PM",
    sectionId: base.sectionId,
    slug: input.slug,
    source: "internal",
    status: "active",
    studentId: student.id,
  });

  await db.orm.public.PlacementMoaCoverage.create({
    agreementReference: `MOA-${input.slug}`,
    companyId: base.companyId,
    coveredFrom: new Date(`${input.officialStartDate}T00:00:00.000Z`)
      .toISOString()
      .slice(0, 10),
    coveredProgramId: base.programId,
    coveredUntil: null,
    coveredWorkplace: null,
    isActive: true,
    notarized: true,
    placementId: placement.id,
    slug: `coverage-${input.slug}`,
    verifiedAt: new Date(`${input.officialStartDate}T00:00:00.000Z`),
    verifiedById: adviser.id,
  });

  return placement;
};

const makeCleanFile = async (
  db: Database,
  input: {
    fileName: string;
    slug: string;
    storageKey?: string;
    uploaderId: bigint;
  }
) =>
  await db.orm.public.File.create({
    mimeType: "application/pdf",
    originalFilename: input.fileName,
    scanStatus: "clean",
    sizeBytes: 2048n,
    slug: input.slug,
    storageKey: input.storageKey ?? `test/${input.slug}.pdf`,
    uploadedById: input.uploaderId,
  });

const storedBytes = new Map<string, Uint8Array>();

const testFileStorage = Layer.succeed(
  FileStorage,
  FileStorage.of({
    delete: () => Effect.void,
    downloadLink: (input) => {
      const bytes = storedBytes.get(input.key);

      return bytes === undefined
        ? Effect.fail(
            fileStorageError({
              reason: "storage_failed",
              transient: false,
            })
          )
        : Effect.succeed(
            `data:application/pdf;base64,${Buffer.from(bytes).toString("base64")}`
          );
    },
    upload: () => Effect.void,
  })
);

describe("OJT records through the ojt-records facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("saves journal notes and time records, and returns student OJT records", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);
      const weekStart = addDaysToDateOnly(currentWeekStart(), -7);
      const monday = addDaysToDateOnly(weekStart, 1);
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
          workDate: monday,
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
          workDate: addDaysToDateOnly(weekStart, 2),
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
          date: monday,
          week: weekStart,
        })
      );

      const records = await run(
        readStudentOjtRecords({ actor: student.actor })
      );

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

  it.each([
    ["internal", "required"],
    ["external", "required"],
    ["internal", "disabled"],
    ["external", "disabled"],
  ] as const)(
    "records physical Narrative on the %s path with pre-check %s",
    async (source, mode) => {
      await withTestDatabase(async ({ db, run }) => {
        const base = await seedBase(db);
        const student = await makeStudent(db, base);

        const placement = await makePlacement(db, base, student, {
          officialStartDate: currentWeekStart(),
          slug: "narrative-check",
        });

        const placementId = placement.slug;
        const scope = { actor: base.adviser, placementId };
        const studentScope = { actor: student.actor, placementId };

        const wrong = {
          ...scope,
          actor: { ...base.adviser, userId: String(student.id) },
        };

        const command = (
          action: Parameters<typeof reviewNarrative>[0]["action"],
          revision = 0,
          physicalRevision = 0
        ) =>
          reviewNarrative({
            physicalRevision,
            ...scope,
            action,
            revision,
            section: "Monthly DTR",
            feedback: "Add signatures",
            comments: "Check each page",
          });

        const submit = async (name: string) => {
          const file = await run(
            saveNarrativeDraft({
              ...studentScope,
              fileName: `${name}.pdf`,
              sizeBytes: 500,
              storageKey: `test/${name}.pdf`,
            })
          );

          return await run(
            submitNarrativeReport({
              ...studentScope,
              documentId: file.documentId,
            })
          );
        };

        await db.orm.public.Placement.where({ id: placement.id }).updateFirst({
          source,
          carryOverMinutes: 300 * 60,
        });

        const requirement = await db.orm.public.Requirement.create({
          slug: "initial",
          name: "Initial requirements",
          scopeProgramId: base.programId,
          scopeTermId: base.termId,
          stage: "pre_deployment",
          createdById: BigInt(base.adviser.userId),
        });

        await db.orm.public.DocumentSubmission.create({
          slug: "initial-waived",
          placementId: placement.id,
          studentId: student.id,
          requirementId: requirement.id,
          status: "waived",
        });
        const initial = await run(readNarrativeReview(scope));
        await run(command("disabled"));
        const disabled = await run(readNarrativeReview(scope));

        const verifyFinalCopy = async () => {
          const final = await run(readNarrativeReview(scope));
          expect([
            final.pending,
            final.approvedAt !== null,
            final.recordedAt !== null,
          ]).toStrictEqual([false, true, true]);
        };

        if (mode === "disabled") {
          await submit("final");
          await run(command("approve", 1));
          await verifyFinalCopy();

          return;
        }

        await run(command("required"));
        const blocked = await run(outcomeOf(command("approve")));
        const first = await submit("first");

        const denied = await run(
          outcomeOf(
            openNarrativeVersion({ ...wrong, documentId: first.documentId })
          )
        );

        const permitted = await run(
          openNarrativeVersion({ ...scope, documentId: first.documentId })
        );

        await run(command("return", 1));
        const returned = await run(readNarrativeWorkspace(studentScope));
        expect({
          mode: initial.mode,
          disabled: disabled.canReceive,
          blocked: blocked.code,
          denied: denied.code,
          file: permitted.fileName,
          returned: returned.review.returned,
          date: returned.review.recordedAt,
        }).toStrictEqual({
          mode: "optional",
          disabled: true,
          blocked: "CONFLICT",
          denied: "NOT_FOUND",
          file: "first.pdf",
          returned: true,
          date: null,
        });
        await submit("corrected");
        const stale = await run(outcomeOf(command("accept", 1)));
        await run(command("accept", 2));
        const checked = await run(readNarrativeReview(scope));
        expect({
          stale: stale.code,
          receipt: checked.recordedAt,
          files: checked.files.map((file) => file.revision),
          prior: checked.history[1]?.feedback,
        }).toStrictEqual({
          stale: "CONFLICT",
          receipt: null,
          files: [2, 1],
          prior: "Monthly DTR · Add signatures · Check each page",
        });
        await run(command("record", 2));
        await run(command("revise", 2, 1));
        const revised = await run(readNarrativeReview(scope));
        const outdated = await run(outcomeOf(command("approve", 2, 1)));
        expect([revised.recordedAt, outdated.code]).toStrictEqual([
          null,
          "CONFLICT",
        ]);
        await submit("final");
        await run(command("record", 3, 2));
        const received = await run(readNarrativeReview(scope));
        await run(command("approve", 3, 3));
        const final = await run(readNarrativeReview(scope));

        const stored = await db.orm.public.Placement.where({
          id: placement.id,
        }).firstOrThrow();

        expect({
          date: final.recordedAt,
          approved: final.approvedAt !== null,
          status: stored.status,
          completed: stored.completedAt,
        }).toStrictEqual({
          date: received.recordedAt,
          approved: true,
          status: "active",
          completed: null,
        });
      });
    }
  );

  it("replaces a private Narrative draft and sends only the current PDF at the official target", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const placement = await makePlacement(db, base, student, {
        officialStartDate: currentWeekStart(),
        slug: "placement-narrative",
      });

      const input = { actor: student.actor, placementId: placement.slug };

      const save = (name: string, sizeBytes = 2048) =>
        saveNarrativeDraft({
          ...input,
          fileName: `${name}.pdf`,
          sizeBytes,
          storageKey: `test/${name}.pdf`,
        });

      const submit = (documentId: string) =>
        submitNarrativeReport({ ...input, documentId });

      const first = await run(save("first"));
      const current = await run(save("current", 25 * 1024 * 1024));

      const oversize = await run(
        outcomeOf(save("oversize", 25 * 1024 * 1024 + 1))
      );

      const workspace = await run(readNarrativeWorkspace(input));
      const premature = await run(outcomeOf(submit(current.documentId)));
      const pending = await run(listNarrativeQueue({ actor: base.adviser }));
      expect({
        draft: workspace.draft,
        oversize: oversize.code,
        premature: premature.code,
        pending,
      }).toStrictEqual({
        draft: current,
        oversize: "VALIDATION",
        premature: "CONFLICT",
        pending: [],
      });
      await db.orm.public.Placement.where({ id: placement.id }).updateFirst({
        carryOverMinutes: 300 * 60,
      });

      const requirement = await db.orm.public.Requirement.create({
        slug: "initial",
        name: "Initial requirements",
        scopeProgramId: base.programId,
        scopeTermId: base.termId,
        stage: "pre_deployment",
        createdById: BigInt(base.adviser.userId),
      });

      await db.orm.public.DocumentSubmission.create({
        slug: "initial-waiver",
        placementId: placement.id,
        studentId: student.id,
        requirementId: requirement.id,
        status: "waived",
      });
      const stale = await run(outcomeOf(submit(first.documentId)));
      const report = await run(submit(current.documentId));
      const replace = await run(outcomeOf(save("after")));
      const replay = await run(outcomeOf(submit(current.documentId)));
      expect({
        stale: stale.code,
        replace: replace.code,
        replay: replay.code,
      }).toStrictEqual({
        stale: "VALIDATION",
        replace: "CONFLICT",
        replay: "VALIDATION",
      });
      expect(report).toMatchObject({
        documentId: current.documentId,
        revision: 1,
        status: "in_review",
      });
      await expect(
        run(listNarrativeQueue({ actor: base.adviser }))
      ).resolves.toStrictEqual([report]);
      await expect(run(readNarrativeWorkspace(input))).resolves.toMatchObject({
        draft: null,
        editable: false,
        submitted: [{ ...current, revision: 1 }],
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

      const narratives = await run(listNarrativeQueue({ actor: base.adviser }));

      const warQueue = await run(listWarQueue({ actor: base.adviser }));

      const deleted = await run(
        deleteWarDraft({ actor: student.actor, weekStart })
      );

      const afterDelete = await run(listWarReports({ actor: student.actor }));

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

  it("creates, edits, and deletes journal notes with ownership and role denials", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const otherStudent = await makeStudent(db, base, {
        email: "student-records-other@test.local",
        enrollmentSlug: "enrollment-records-other",
        slug: "student-records-other",
        studentCode: "20260090",
      });

      const weekStart = addDaysToDateOnly(currentWeekStart(), -7);
      const officialStart = addDaysToDateOnly(weekStart, -14);

      await makePlacement(db, base, student, {
        officialStartDate: officialStart,
        slug: "placement-journal",
      });
      await makePlacement(db, base, otherStudent, {
        officialStartDate: officialStart,
        slug: "placement-journal-other",
      });

      const created = await run(
        saveJournalNote({
          actor: student.actor,
          body: "Reviewed the onboarding checklist.",
          entryDate: weekStart,
        })
      );

      const edited = await run(
        saveJournalNote({
          actor: student.actor,
          body: "Reviewed the onboarding checklist and shadowed support tickets.",
          entryDate: weekStart,
          entryId: created.entry.id,
        })
      );

      const workspace = await run(
        readJournalWorkspace({
          actor: student.actor,
          date: weekStart,
          search: null,
        })
      );

      const otherUpdate = await run(
        outcomeOf(
          saveJournalNote({
            actor: otherStudent.actor,
            body: "Take over the note",
            entryDate: weekStart,
            entryId: created.entry.id,
          })
        )
      );

      const otherDelete = await run(
        outcomeOf(
          deleteJournalNote({
            actor: otherStudent.actor,
            entryId: created.entry.id,
          })
        )
      );

      const otherWorkspace = await run(
        readJournalWorkspace({
          actor: otherStudent.actor,
          date: weekStart,
          search: null,
        })
      );

      const roleDenials = {
        delete: await run(
          outcomeOf(
            deleteJournalNote({
              actor: base.adviser,
              entryId: created.entry.id,
            })
          )
        ),
        read: await run(
          outcomeOf(
            readJournalWorkspace({
              actor: base.adviser,
              date: weekStart,
              search: null,
            })
          )
        ),
        save: await run(
          outcomeOf(
            saveJournalNote({
              actor: base.adviser,
              body: "Adviser note attempt",
              entryDate: weekStart,
            })
          )
        ),
      };

      const deleted = await run(
        deleteJournalNote({
          actor: student.actor,
          entryId: created.entry.id,
        })
      );

      const workspaceAfterDelete = await run(
        readJournalWorkspace({
          actor: student.actor,
          date: weekStart,
          search: null,
        })
      );

      expect({
        created: {
          body: created.entry.body,
          created: created.created,
          entryDate: created.entry.entryDate,
          previousBody: created.previousBody,
        },
        deleted,
        edited: {
          body: edited.entry.body,
          created: edited.created,
          previousBody: edited.previousBody,
          sameId: edited.entry.id === created.entry.id,
        },
        otherDelete,
        otherUpdate,
        otherWorkspace:
          otherWorkspace.kind === "ready"
            ? otherWorkspace.entries
            : otherWorkspace.kind,
        roleDenials,
        workspace:
          workspace.kind === "ready"
            ? workspace.entries.map((entry) => ({
                body: entry.body,
                entryDate: entry.entryDate,
              }))
            : workspace.kind,
        workspaceAfterDelete:
          workspaceAfterDelete.kind === "ready"
            ? workspaceAfterDelete.entries
            : workspaceAfterDelete.kind,
      }).toStrictEqual({
        created: {
          body: "Reviewed the onboarding checklist.",
          created: true,
          entryDate: weekStart,
          previousBody: null,
        },
        deleted: { entryDate: weekStart, id: created.entry.id },
        edited: {
          body: "Reviewed the onboarding checklist and shadowed support tickets.",
          created: false,
          previousBody: "Reviewed the onboarding checklist.",
          sameId: true,
        },
        otherDelete: { code: "NOT_FOUND", message: "Journal entry not found." },
        otherUpdate: { code: "NOT_FOUND", message: "Journal entry not found." },
        otherWorkspace: [],
        roleDenials: {
          delete: forbidden,
          read: forbidden,
          save: forbidden,
        },
        workspace: [
          {
            body: "Reviewed the onboarding checklist and shadowed support tickets.",
            entryDate: weekStart,
          },
        ],
        workspaceAfterDelete: [],
      });
    });
  });

  it("saves and corrects time records, rejecting duplicate, locked, overlapping and wrong-role entries", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const otherStudent = await makeStudent(db, base, {
        email: "student-time-other@test.local",
        enrollmentSlug: "enrollment-time-other",
        slug: "student-time-other",
        studentCode: "20260091",
      });

      const weekStart = addDaysToDateOnly(currentWeekStart(), -7);
      const monday = addDaysToDateOnly(weekStart, 1);
      const tuesday = addDaysToDateOnly(weekStart, 2);
      const wednesday = addDaysToDateOnly(weekStart, 3);
      const officialStart = addDaysToDateOnly(weekStart, -14);

      await makePlacement(db, base, student, {
        officialStartDate: officialStart,
        slug: "placement-time",
      });
      await makePlacement(db, base, otherStudent, {
        officialStartDate: officialStart,
        slug: "placement-time-other",
      });

      const mondaySaved = await run(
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
          workDate: monday,
        })
      );

      const mondaySlug = mondaySaved.records[0]?.slug ?? "";

      const tuesdaySaved = await run(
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
          workDate: tuesday,
        })
      );

      const tuesdaySlug = tuesdaySaved.records[0]?.slug ?? "";

      const duplicateDate = await run(
        outcomeOf(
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
            workDate: tuesday,
          })
        )
      );

      const corrected = await run(
        saveTimeRecord({
          actor: student.actor,
          breakMinutes: 30,
          endTime: "12:00",
          entryId: mondaySlug,
          excessExplanation: null,
          intervals: [],
          mode: "simple",
          offScheduleExplanation: null,
          startTime: "09:00",
          workDate: monday,
        })
      );

      const moveConflict = await run(
        outcomeOf(
          saveTimeRecord({
            actor: student.actor,
            breakMinutes: 0,
            endTime: "14:00",
            entryId: mondaySlug,
            excessExplanation: null,
            intervals: [],
            mode: "simple",
            offScheduleExplanation: null,
            startTime: "13:00",
            workDate: tuesday,
          })
        )
      );

      const overlap = await run(
        outcomeOf(
          saveTimeRecord({
            actor: student.actor,
            breakMinutes: null,
            endTime: null,
            entryId: null,
            excessExplanation: null,
            intervals: [
              { end: "11:00", start: "09:00" },
              { end: "12:00", start: "10:00" },
            ],
            mode: "intervals",
            offScheduleExplanation: null,
            startTime: null,
            workDate: wednesday,
          })
        )
      );

      const submitted = await run(
        submitTimeRecord({
          actor: student.actor,
          slug: tuesdaySlug,
        })
      );

      const lockedCorrection = await run(
        outcomeOf(
          saveTimeRecord({
            actor: student.actor,
            breakMinutes: 0,
            endTime: "10:00",
            entryId: tuesdaySlug,
            excessExplanation: null,
            intervals: [],
            mode: "simple",
            offScheduleExplanation: null,
            startTime: "09:00",
            workDate: tuesday,
          })
        )
      );

      const ownershipDenials = {
        correct: await run(
          outcomeOf(
            saveTimeRecord({
              actor: otherStudent.actor,
              breakMinutes: 0,
              endTime: "10:00",
              entryId: mondaySlug,
              excessExplanation: null,
              intervals: [],
              mode: "simple",
              offScheduleExplanation: null,
              startTime: "09:00",
              workDate: monday,
            })
          )
        ),
        submit: await run(
          outcomeOf(
            submitTimeRecord({
              actor: otherStudent.actor,
              slug: mondaySlug,
            })
          )
        ),
        void: await run(
          outcomeOf(
            voidTimeRecord({
              actor: otherStudent.actor,
              slug: mondaySlug,
            })
          )
        ),
      };

      const roleDenials = {
        save: await run(
          outcomeOf(
            saveTimeRecord({
              actor: base.adviser,
              breakMinutes: 0,
              endTime: "10:00",
              entryId: null,
              excessExplanation: null,
              intervals: [],
              mode: "simple",
              offScheduleExplanation: null,
              startTime: "09:00",
              workDate: wednesday,
            })
          )
        ),
        submit: await run(
          outcomeOf(
            submitTimeRecord({
              actor: base.adviser,
              slug: mondaySlug,
            })
          )
        ),
      };

      const workspace = await run(
        readTimeWorkspace({
          actor: student.actor,
          date: monday,
          week: weekStart,
        })
      );

      expect({
        corrected: {
          created: corrected.created,
          previous: corrected.previous,
          record: corrected.records[0],
        },
        duplicateDate,
        lockedCorrection,
        mondaySaved: {
          created: mondaySaved.created,
          record: mondaySaved.records[0],
        },
        moveConflict,
        overlap,
        ownershipDenials,
        roleDenials,
        submitted: {
          status: submitted.status,
          workDate: submitted.workDate,
        },
        workspace:
          workspace.kind === "ready"
            ? {
                kind: workspace.kind,
                selectedRecord:
                  workspace.selectedRecord === null
                    ? null
                    : {
                        breakMinutes: workspace.selectedRecord.breakMinutes,
                        renderedMinutes:
                          workspace.selectedRecord.renderedMinutes,
                        status: workspace.selectedRecord.status,
                        timeIn: workspace.selectedRecord.timeIn,
                        timeOut: workspace.selectedRecord.timeOut,
                        workDate: workspace.selectedRecord.workDate,
                      },
              }
            : { kind: workspace.kind },
      }).toStrictEqual({
        corrected: {
          created: false,
          previous: {
            breakMinutes: 0,
            renderedMinutes: 120,
            status: "draft",
            timeIn: "09:00",
            timeOut: "11:00",
          },
          record: {
            breakMinutes: 30,
            excessMinutes: 0,
            offSchedule: false,
            renderedMinutes: 150,
            slug: mondaySlug,
            status: "draft",
            timeIn: "09:00",
            timeOut: "12:00",
            workDate: monday,
          },
        },
        duplicateDate: {
          code: "CONFLICT",
          message:
            "This date already has a time record. Edit the existing record instead.",
        },
        lockedCorrection: {
          code: "CONFLICT",
          message:
            "This record is waiting for adviser review. It is locked while your adviser reviews it.",
        },
        mondaySaved: {
          created: true,
          record: {
            breakMinutes: 0,
            excessMinutes: 0,
            offSchedule: false,
            renderedMinutes: 120,
            slug: mondaySlug,
            status: "draft",
            timeIn: "09:00",
            timeOut: "11:00",
            workDate: monday,
          },
        },
        moveConflict: {
          code: "CONFLICT",
          message:
            "This date already has a time record. Edit the existing record instead.",
        },
        overlap: {
          code: "VALIDATION",
          message: "Work intervals must not overlap. Check interval 2.",
        },
        ownershipDenials: {
          correct: { code: "NOT_FOUND", message: "Time record not found." },
          submit: { code: "NOT_FOUND", message: "Time record not found." },
          void: { code: "NOT_FOUND", message: "Time record not found." },
        },
        roleDenials: {
          save: forbidden,
          submit: forbidden,
        },
        submitted: { status: "submitted", workDate: tuesday },
        workspace: {
          kind: "ready",
          selectedRecord: {
            breakMinutes: 30,
            renderedMinutes: 150,
            status: "draft",
            timeIn: "09:00",
            timeOut: "12:00",
            workDate: monday,
          },
        },
      });
    });
  });

  it("blocks draft and signed report writes without notarized coverage", async () => {
    await withTestDatabase(
      async ({ db, run }) => {
        const base = await seedBase(db);
        const student = await makeStudent(db, base);
        const weekStart = addDaysToDateOnly(currentWeekStart(), -7);

        const placement = await makePlacement(db, base, student, {
          officialStartDate: weekStart,
          slug: "placement-war-blocked",
        });

        await db.orm.public.PlacementMoaCoverage.where({
          placementId: placement.id,
        }).deleteAll();

        const bytes = Buffer.from("%PDF-1.4\nblocked report\n%%EOF\n");
        const storageKey = "test/war-blocked.pdf";
        storedBytes.set(storageKey, bytes);

        const file = await makeCleanFile(db, {
          fileName: "signed-blocked.pdf",
          slug: "war-blocked",
          storageKey,
          uploaderId: student.id,
        });

        const draft = await run(
          saveWarDraft({
            actor: student.actor,
            days: [
              {
                accomplishments: "Tested the onboarding flow.",
                netMinutes: 120,
                ranges: [{ endMinute: 660, startMinute: 540 }],
                workDate: weekStart,
              },
            ],
            weekStart,
          }).pipe(Effect.flip)
        );

        const signed = await run(
          submitSignedWar({
            actor: student.actor,
            contentSha256: createHash("sha256").update(bytes).digest("hex"),
            documentId: file.slug,
            weekStart,
          }).pipe(Effect.flip)
        );

        const blocked = {
          _tag: "OjtRecordsConflictError",
          reason: "recording_blocked",
        };

        expect(draft).toMatchObject(blocked);
        expect(signed).toMatchObject(blocked);
        await expect(
          db.orm.public.WeeklyReport.where({ placementId: placement.id })
            .aggregate((a) => ({ total: a.count() }))
            .then((r) => r.total)
        ).resolves.toBe(0);
        await expect(
          db.orm.public.TimeRecord.where({ placementId: placement.id })
            .aggregate((a) => ({ total: a.count() }))
            .then((r) => r.total)
        ).resolves.toBe(0);
      },
      { fileStorage: testFileStorage }
    );
  });

  it("runs weekly report draft, submit, return and record decisions with role denials", async () => {
    await withTestDatabase(
      async ({ db, run }) => {
        const base = await seedBase(db);
        const student = await makeStudent(db, base);
        const weekStart = addDaysToDateOnly(currentWeekStart(), -7);
        const officialStart = addDaysToDateOnly(weekStart, -21);

        const placement = await makePlacement(db, base, student, {
          officialStartDate: officialStart,
          slug: "placement-war-lifecycle",
        });

        const firstFile = await makeCleanFile(db, {
          fileName: "signed-week-1.pdf",
          slug: "war-file-1",
          uploaderId: student.id,
        });

        const secondFile = await makeCleanFile(db, {
          fileName: "signed-week-1-revised.pdf",
          slug: "war-file-2",
          uploaderId: student.id,
        });

        const firstBytes = new Uint8Array(
          Buffer.from("%PDF-1.4\nfirst signed report\n%%EOF\n")
        );

        const secondBytes = new Uint8Array(
          Buffer.from("%PDF-1.4\nsecond signed report\n%%EOF\n")
        );

        storedBytes.set("test/war-file-1.pdf", firstBytes);
        storedBytes.set("test/war-file-2.pdf", secondBytes);

        const firstHash = createHash("sha256").update(firstBytes).digest("hex");

        const secondHash = createHash("sha256")
          .update(secondBytes)
          .digest("hex");

        const draft = await run(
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

        await db.orm.public.WeeklyReport.where({
          placementId: placement.id,
          weekStartDate: new Date(weekStart).toISOString().slice(0, 10),
        }).updateFirst({
          dayStatuses: {
            [addDaysToDateOnly(weekStart, 6)]: "day_off",
          },
        });

        const submitted = await run(
          submitSignedWar({
            actor: student.actor,
            contentSha256: firstHash,
            documentId: firstFile.slug,
            weekStart,
          })
        );

        const { reportId } = submitted;

        const queueAfterSubmit = await run(
          listWarQueue({ actor: base.adviser })
        );

        const roleDenials = {
          adviserSaveDraft: await run(
            outcomeOf(
              saveWarDraft({
                actor: base.adviser,
                days: [
                  {
                    accomplishments: "Adviser draft attempt",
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
            )
          ),
          adviserSubmit: await run(
            outcomeOf(
              submitSignedWar({
                actor: base.adviser,
                contentSha256: firstHash,
                documentId: firstFile.slug,
                weekStart,
              })
            )
          ),
          studentDecide: await run(
            outcomeOf(
              decideWar({
                actor: student.actor,
                decision: "record",
                recordedMinutes: 120,
                submissionId: reportId,
              })
            )
          ),
        };

        const returned = await run(
          decideWar({
            actor: base.adviser,
            decision: "return",
            reason: "Add more detail on the testing work.",
            submissionId: reportId,
          })
        );

        const queueAfterReturn = await run(
          listWarQueue({ actor: base.adviser })
        );

        const weekAfterReturn = await run(
          readStudentWarWeek({
            actor: student.actor,
            copyJournalSlug: null,
            week: weekStart,
          })
        );

        const revisedDraft = await run(
          saveWarDraft({
            actor: student.actor,
            days: [
              {
                accomplishments: "Built and tested the onboarding flow.",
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

        const staleSignature = await run(
          submitSignedWar({
            actor: student.actor,
            contentSha256: firstHash,
            documentId: firstFile.slug,
            weekStart,
          }).pipe(Effect.flip)
        );

        expect(staleSignature).toMatchObject({
          _tag: "OjtRecordsValidationError",
          reason: "hash_mismatch",
        });

        const resubmitted = await run(
          submitSignedWar({
            actor: student.actor,
            contentSha256: secondHash,
            documentId: secondFile.slug,
            weekStart,
          })
        );

        const recorded = await run(
          decideWar({
            actor: base.adviser,
            decision: "record",
            recordedMinutes: 120,
            submissionId: reportId,
          })
        );

        const versions = await db.orm.public.WeeklyReportVersion.where((x) =>
          x.report.some((r) => r.slug.eq(reportId))
        )
          .select("fileId", "revision", "summary")
          .orderBy((x) => x.revision.asc())
          .all();

        expect(
          versions.map(({ fileId, revision }) => ({ fileId, revision }))
        ).toStrictEqual([
          { fileId: firstFile.id, revision: 1 },
          { fileId: secondFile.id, revision: 2 },
        ]);
        expect(versions[0]?.summary).toContain("Built the onboarding flow.");
        expect(versions[1]?.summary).toContain(
          "Built and tested the onboarding flow."
        );

        const selection = {
          actor: student.actor,
          placementSlug: placement.slug,
        };

        const documents = await run(listNarrativeDocuments(selection));

        const read = (key: string) =>
          Effect.succeed(storedBytes.get(key) ?? null);

        const archive = await run(
          downloadNarrativeDocuments({
            ...selection,
            read,
            documentIds: [secondFile.slug],
          })
        );

        const stale = await run(
          Effect.flip(
            downloadNarrativeDocuments({
              ...selection,
              read,
              documentIds: [secondFile.slug, firstFile.slug],
            })
          )
        );

        const queueAfterRecord = await run(
          listWarQueue({ actor: base.adviser })
        );

        const weekAfterRecord = await run(
          readStudentWarWeek({
            actor: student.actor,
            copyJournalSlug: null,
            week: weekStart,
          })
        );

        expect({
          bundle: {
            ids: documents.map((file) => file.documentId),
            current: Buffer.from(archive).includes(secondBytes),
            old: Buffer.from(archive).includes(firstBytes),
            stale: stale._tag,
          },
          draft: {
            days: draft.days.length,
            weekStart: draft.weekStart,
            weeklyMinutes: draft.weeklyMinutes,
          },
          queueAfterRecord: queueAfterRecord.length,
          queueAfterReturn: queueAfterReturn.length,
          queueAfterSubmit: queueAfterSubmit.map((row) => ({
            reportId: row.reportId,
            status: row.status,
            studentName: row.studentName,
          })),
          recorded: {
            recordedMinutes: recorded.recordedMinutes,
            reportId: recorded.reportId,
            returnReason: recorded.returnReason,
            status: recorded.status,
          },
          resubmitted: {
            contentSha256: resubmitted.contentSha256,
            documentId: resubmitted.documentId,
            reportId: resubmitted.reportId,
            status: resubmitted.status,
          },
          returned: {
            recordedMinutes: returned.recordedMinutes,
            reportId: returned.reportId,
            returnReason: returned.returnReason,
            status: returned.status,
          },
          revisedDraft: {
            days: revisedDraft.days.length,
            weeklyMinutes: revisedDraft.weeklyMinutes,
          },
          roleDenials,
          submitted: {
            contentSha256: submitted.contentSha256,
            documentId: submitted.documentId,
            reportId: submitted.reportId,
            status: submitted.status,
            studentName: submitted.studentName,
          },
          weekAfterRecord:
            weekAfterRecord.kind === "ready"
              ? {
                  editable: weekAfterRecord.editable,
                  kind: weekAfterRecord.kind,
                  status: weekAfterRecord.status,
                }
              : { kind: weekAfterRecord.kind },
          weekAfterReturn:
            weekAfterReturn.kind === "ready"
              ? {
                  editable: weekAfterReturn.editable,
                  kind: weekAfterReturn.kind,
                  status: weekAfterReturn.status,
                }
              : { kind: weekAfterReturn.kind },
        }).toStrictEqual({
          bundle: {
            ids: [secondFile.slug],
            current: true,
            old: false,
            stale: "OjtRecordsNotFoundError",
          },
          draft: {
            days: 1,
            weekStart: new Date(weekStart).toISOString(),
            weeklyMinutes: 120,
          },
          queueAfterRecord: 0,
          queueAfterReturn: 0,
          queueAfterSubmit: [
            {
              reportId,
              status: "in_review",
              studentName: "Mika Records",
            },
          ],
          recorded: {
            recordedMinutes: 120,
            reportId,
            returnReason: null,
            status: "recorded",
          },
          resubmitted: {
            contentSha256: secondHash,
            documentId: secondFile.slug,
            reportId,
            status: "in_review",
          },
          returned: {
            recordedMinutes: null,
            reportId,
            returnReason: "Add more detail on the testing work.",
            status: "returned",
          },
          revisedDraft: {
            days: 1,
            weeklyMinutes: 120,
          },
          roleDenials: {
            adviserSaveDraft: forbidden,
            adviserSubmit: forbidden,
            studentDecide: forbidden,
          },
          submitted: {
            contentSha256: firstHash,
            documentId: firstFile.slug,
            reportId,
            status: "in_review",
            studentName: "Mika Records",
          },
          weekAfterRecord: {
            editable: false,
            kind: "ready",
            status: "approved",
          },
          weekAfterReturn: {
            editable: true,
            kind: "ready",
            status: "needs_revision",
          },
        });
      },
      { fileStorage: testFileStorage }
    );
  });

  it("returns typed ojt-records errors for invalid and duplicate time records", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);
      const weekStart = addDaysToDateOnly(currentWeekStart(), -7);
      const officialStart = addDaysToDateOnly(weekStart, -14);

      await makePlacement(db, base, student, {
        officialStartDate: officialStart,
        slug: "placement-typed-time",
      });

      const invalid = await run(
        saveTimeRecord({
          actor: student.actor,
          breakMinutes: null,
          endTime: null,
          entryId: null,
          excessExplanation: null,
          intervals: [
            { end: "11:00", start: "09:00" },
            { end: "12:00", start: "10:00" },
          ],
          mode: "intervals",
          offScheduleExplanation: null,
          startTime: null,
          workDate: weekStart,
        }).pipe(
          Effect.match({
            onFailure: (error) => error,
            onSuccess: () => null,
          })
        )
      );

      if (!(invalid instanceof OjtRecordsValidationError)) {
        throw new TypeError("Expected an ojt-records validation error.");
      }

      await run(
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

      const repeated = await run(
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
        }).pipe(
          Effect.match({
            onFailure: (error) => error,
            onSuccess: () => null,
          })
        )
      );

      if (!(repeated instanceof OjtRecordsConflictError)) {
        throw new TypeError("Expected an ojt-records conflict error.");
      }

      expect({
        invalid: {
          reason: invalid.reason,
          tag: invalid._tag,
          transient: invalid.transient,
        },
        repeated: {
          reason: repeated.reason,
          tag: repeated._tag,
          transient: repeated.transient,
        },
      }).toStrictEqual({
        invalid: {
          reason: "time_record_invalid",
          tag: "OjtRecordsValidationError",
          transient: false,
        },
        repeated: {
          reason: "time_date_taken",
          tag: "OjtRecordsConflictError",
          transient: false,
        },
      });
    });
  });

  it("verifies the signed WAR hash against stored file bytes before recording it", async () => {
    storedBytes.clear();

    await withTestDatabase(
      async ({ db, run }) => {
        const base = await seedBase(db);
        const student = await makeStudent(db, base);
        const weekStart = addDaysToDateOnly(currentWeekStart(), -7);
        const officialStart = addDaysToDateOnly(weekStart, -14);

        const placement = await makePlacement(db, base, student, {
          officialStartDate: officialStart,
          slug: "placement-war-hash",
        });

        const bytes = new Uint8Array(
          Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n")
        );

        const storageKey = "test/war-hash-check.pdf";

        storedBytes.set(storageKey, bytes);

        const file = await makeCleanFile(db, {
          fileName: "signed-hash-check.pdf",
          slug: "war-hash-check",
          storageKey,
          uploaderId: student.id,
        });

        const realHash = createHash("sha256").update(bytes).digest("hex");
        const fakeHash = "c".repeat(64);

        const fabricated = await run(
          outcomeOf(
            submitSignedWar({
              actor: student.actor,
              contentSha256: fakeHash,
              documentId: file.slug,
              weekStart,
            })
          )
        );

        const afterFabrication = await db.orm.public.File.where({
          id: file.id,
        }).firstOrThrow();

        const reportsAfterFabrication = await db.orm.public.WeeklyReport.where({
          placementId: placement.id,
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total);

        const submitted = await run(
          submitSignedWar({
            actor: student.actor,
            contentSha256: realHash,
            documentId: file.slug,
            weekStart,
          })
        );

        const afterSubmit = await db.orm.public.File.where({
          id: file.id,
        }).firstOrThrow();

        expect({
          afterFabrication: afterFabrication.checksumSha256,
          afterSubmit: afterSubmit.checksumSha256,
          fabricated,
          reportsAfterFabrication,
          submitted: {
            contentSha256: submitted.contentSha256,
            documentId: submitted.documentId,
            status: submitted.status,
          },
        }).toStrictEqual({
          afterFabrication: null,
          afterSubmit: realHash,
          fabricated: {
            code: "VALIDATION",
            message: "The file hash does not match the signed report.",
          },
          reportsAfterFabrication: 0,
          submitted: {
            contentSha256: realHash,
            documentId: file.slug,
            status: "in_review",
          },
        });
      },
      { fileStorage: testFileStorage }
    );
  });

  it("flags a mismatched printed total and audits the recorded week minutes", async () => {
    storedBytes.clear();

    await withTestDatabase(
      async ({ db, run }) => {
        const base = await seedBase(db);
        const student = await makeStudent(db, base);
        const weekStart = addDaysToDateOnly(currentWeekStart(), -7);
        const officialStart = addDaysToDateOnly(weekStart, -21);

        const placement = await makePlacement(db, base, student, {
          officialStartDate: officialStart,
          slug: "placement-war-minutes",
        });

        const bytes = new Uint8Array(Buffer.from("%PDF-1.4\n%%EOF\n"));
        const storageKey = "test/war-minutes.pdf";

        storedBytes.set(storageKey, bytes);

        const file = await makeCleanFile(db, {
          fileName: "signed-minutes.pdf",
          slug: "war-minutes-file",
          storageKey,
          uploaderId: student.id,
        });

        const realHash = createHash("sha256").update(bytes).digest("hex");

        await run(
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

        await db.orm.public.WeeklyReport.where({
          placementId: placement.id,
          weekStartDate: new Date(weekStart).toISOString().slice(0, 10),
        }).updateFirst({
          dayStatuses: {
            [addDaysToDateOnly(weekStart, 6)]: "day_off",
          },
        });

        const submitted = await run(
          submitSignedWar({
            actor: student.actor,
            contentSha256: realHash,
            documentId: file.slug,
            weekStart,
          })
        );

        const mismatch = await run(
          outcomeOf(
            decideWar({
              actor: base.adviser,
              decision: "record",
              recordedMinutes: 480,
              submissionId: submitted.reportId,
            })
          )
        );

        const auditAfterMismatch = await db.orm.public.AuditLog.where({
          action: "weekly_report.record",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total);

        const recorded = await run(
          decideWar({
            actor: base.adviser,
            decision: "record",
            recordedMinutes: 120,
            submissionId: submitted.reportId,
          })
        );

        const audit = await db.orm.public.AuditLog.where({
          action: "weekly_report.record",
        }).firstOrThrow();

        const noticeJob = await db.orm.public.Job.where({
          jobType: "email_notification",
        }).firstOrThrow();

        expect({
          auditAfterMismatch,
          auditMinutes: hasRecordedMinutes(audit.newValues)
            ? audit.newValues.recordedMinutes
            : undefined,
          mismatch: mismatch.code,
          noticeMinutes: hasNoticeMinutes(noticeJob.payload)
            ? noticeJob.payload.variables?.minutes
            : undefined,
          recordedMinutes: recorded.recordedMinutes,
        }).toStrictEqual({
          auditAfterMismatch: 0,
          auditMinutes: 120,
          mismatch: "CONFLICT",
          noticeMinutes: "120",
          recordedMinutes: 120,
        });
      },
      { fileStorage: testFileStorage }
    );
  });

  it("rejects rolled calendar dates when saving a weekly report draft", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);
      const weekStart = addDaysToDateOnly(currentWeekStart(), -7);
      const officialStart = addDaysToDateOnly(weekStart, -14);

      await makePlacement(db, base, student, {
        officialStartDate: officialStart,
        slug: "placement-war-date",
      });

      const rolled = await run(
        outcomeOf(
          saveWarDraft({
            actor: student.actor,
            days: [
              {
                accomplishments: "Built the onboarding flow.",
                netMinutes: 120,
                ranges: [{ endMinute: 660, startMinute: 540 }],
                workDate: "2026-02-28",
              },
            ],
            department: "IT",
            supervisorContact: "supervisor@records.test",
            supervisorName: "Sam Supervisor",
            weekStart: "2026-02-31",
          })
        )
      );

      expect(rolled).toStrictEqual({
        code: "VALIDATION",
        message: "Enter the week start date.",
      });
    });
  });

  it("denies Admin progress and queues and limits queues and progress to active Adviser assignment scope", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);
      const weekStart = addDaysToDateOnly(currentWeekStart(), -7);
      const weekEnd = addDaysToDateOnly(weekStart, 6);
      const officialStart = addDaysToDateOnly(weekStart, -14);

      const placement = await makePlacement(db, base, student, {
        officialStartDate: officialStart,
        slug: "placement-adviser-scope",
      });

      const otherProgram = await db.orm.public.Program.create({
        abbreviation: "BSCS",
        institutionId: base.institutionId,
        name: "BS Computer Science",
        ojtStartYear: 4,
        requiredHoursDefault: 300,
        slug: "bscs-scope",
        totalYearLevels: 4,
      });

      const otherSection = await db.orm.public.Section.create({
        generatedName: "BSCS 4-A",
        programId: otherProgram.id,
        sectionIdentifier: "A",
        slug: "bscs-4a-scope",
        termId: base.termId,
        yearLevel: 4,
      });

      const otherStudent = await makeStudent(db, base, {
        email: "student-records-scope@test.local",
        enrollmentSlug: "enrollment-records-scope",
        slug: "student-records-scope",
        studentCode: "20260091",
      });

      await db.orm.public.Enrollment.where({
        id: otherStudent.enrollmentId,
      }).updateFirst({
        programId: otherProgram.id,
        sectionId: otherSection.id,
      });

      const adviser = await db.orm.public.User.where({
        slug: "adviser-records",
      }).firstOrThrow();

      const otherPlacement = await db.orm.public.Placement.create({
        adviserId: adviser.id,
        companyId: base.companyId,
        confirmedAt: new Date(`${officialStart}T00:00:00.000Z`),
        enrollmentId: otherStudent.enrollmentId,
        officialStartDate: officialStart,
        positionTitle: "OJT Intern",
        programId: otherProgram.id,
        requiredHoursSnapshot: 300,
        schedule: "Monday to Friday 8:00 AM to 5:00 PM",
        sectionId: otherSection.id,
        slug: "placement-other-adviser-scope",
        source: "internal",
        status: "active",
        studentId: otherStudent.id,
      });

      const requirement = await db.orm.public.Requirement.create({
        createdById: BigInt(base.adviser.userId),
        name: "Narrative report",
        slug: "narrative-report-scope",
        stage: "completion",
        submissionMode: "digital",
      });

      await db.orm.public.DocumentSubmission.createAll([
        {
          placementId: placement.id,
          requirementId: requirement.id,
          slug: "narrative-scope-a",
          status: "submitted",
          studentId: student.id,
          submittedAt: new Date(),
        },
        {
          placementId: otherPlacement.id,
          requirementId: requirement.id,
          slug: "narrative-scope-b",
          status: "submitted",
          studentId: otherStudent.id,
          submittedAt: new Date(),
        },
      ]);

      await db.orm.public.WeeklyReport.createAll([
        {
          placementId: placement.id,
          slug: "war-scope-a",
          status: "submitted",
          studentId: student.id,
          submittedAt: new Date(),
          summary: "",
          weekEndDate: weekEnd,
          weekStartDate: weekStart,
        },
        {
          placementId: otherPlacement.id,
          slug: "war-scope-b",
          status: "submitted",
          studentId: otherStudent.id,
          submittedAt: new Date(),
          summary: "",
          weekEndDate: weekEnd,
          weekStartDate: weekStart,
        },
      ]);

      const adminUser = await db.orm.public.User.where({
        slug: "test-admin",
      }).firstOrThrow();

      const admin: Actor = {
        assignmentId: adminUser.slug,
        role: "admin",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(adminUser.id),
      };

      const adviserNarratives = await run(
        listNarrativeQueue({ actor: base.adviser })
      );

      const adviserWar = await run(listWarQueue({ actor: base.adviser }));

      const ownProgress = await run(
        readPlacementProgress({
          actor: base.adviser,
          placementId: placement.slug,
        })
      );

      const wrongScopeProgress = await run(
        outcomeOf(
          readPlacementProgress({
            actor: base.adviser,
            placementId: otherPlacement.slug,
          })
        )
      );

      const adminDenials = {
        narrativeQueue: await run(
          outcomeOf(listNarrativeQueue({ actor: admin }))
        ),
        pefForm: await run(
          outcomeOf(openPefForm({ actor: admin, placementId: placement.slug }))
        ),
        progress: await run(
          outcomeOf(
            readPlacementProgress({
              actor: admin,
              placementId: placement.slug,
            })
          )
        ),
        warQueue: await run(outcomeOf(listWarQueue({ actor: admin }))),
      };

      await db.orm.public.AdviserAssignment.where({
        slug: "assignment-records",
      }).updateFirst({ revokedAt: new Date() });

      const revoked = {
        decideNarrative: await run(
          outcomeOf(
            decideNarrativeReport({
              actor: base.adviser,
              decision: "return",
              reason: "Please revise this narrative report.",
              submissionId: "narrative-scope-a",
            })
          )
        ),
        decideWar: await run(
          outcomeOf(
            decideWar({
              actor: base.adviser,
              decision: "return",
              reason: "Please revise this weekly report.",
              submissionId: "war-scope-a",
            })
          )
        ),
        narrativeQueue: await run(listNarrativeQueue({ actor: base.adviser })),
        progress: await run(
          outcomeOf(
            readPlacementProgress({
              actor: base.adviser,
              placementId: placement.slug,
            })
          )
        ),
        review: await run(
          outcomeOf(
            readNarrativeReview({
              actor: base.adviser,
              placementId: placement.slug,
            })
          )
        ),
        warQueue: await run(listWarQueue({ actor: base.adviser })),
      };

      const nextTerm = await db.orm.public.AcademicTerm.create({
        academicYear: "2027-2028",
        code: "2027-1",
        endDate: "2027-12-18",
        institutionId: base.institutionId,
        name: "2027-2028 First Semester",
        semester: "first",
        slug: "2027-1-scope",
        startDate: "2027-08-16",
        status: "upcoming",
      });

      await db.orm.public.AdviserAssignment.where({
        slug: "assignment-records",
      }).updateFirst({ revokedAt: null, termId: nextTerm.id });

      const staleTerm = {
        narrativeQueue: await run(listNarrativeQueue({ actor: base.adviser })),
        progress: await run(
          outcomeOf(
            readPlacementProgress({
              actor: base.adviser,
              placementId: placement.slug,
            })
          )
        ),
        warQueue: await run(listWarQueue({ actor: base.adviser })),
      };

      expect({
        adminDenials,
        adviser: {
          narratives: adviserNarratives.map((row) => row.id).toSorted(),
          ownProgress: ownProgress.placementId,
          war: adviserWar.map((row) => row.placementId).toSorted(),
          wrongScopeProgress: wrongScopeProgress.code,
        },
        revoked: {
          decideNarrative: revoked.decideNarrative.code,
          decideWar: revoked.decideWar.code,
          narrativeQueue: revoked.narrativeQueue,
          progress: revoked.progress.code,
          review: revoked.review.code,
          warQueue: revoked.warQueue,
        },
        staleTerm: {
          narrativeQueue: staleTerm.narrativeQueue,
          progress: staleTerm.progress.code,
          warQueue: staleTerm.warQueue,
        },
      }).toStrictEqual({
        adminDenials: {
          narrativeQueue: forbidden,
          pefForm: forbidden,
          progress: forbidden,
          warQueue: forbidden,
        },
        adviser: {
          narratives: ["narrative-scope-a"],
          ownProgress: "placement-adviser-scope",
          war: ["placement-adviser-scope"],
          wrongScopeProgress: "NOT_FOUND",
        },
        revoked: {
          decideNarrative: "NOT_FOUND",
          decideWar: "NOT_FOUND",
          narrativeQueue: [],
          progress: "NOT_FOUND",
          review: "NOT_FOUND",
          warQueue: [],
        },
        staleTerm: {
          narrativeQueue: [],
          progress: "NOT_FOUND",
          warQueue: [],
        },
      });
    });
  });

  it("paginates the adviser war queue with stable order and unchanged row fields", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const placement = await makePlacement(db, base, student, {
        officialStartDate: "2026-08-16",
        slug: "war-queue-pagination",
      });

      const total = 25;
      const start = new Date("2026-09-07T00:00:00.000Z");

      await db.orm.public.WeeklyReport.createAll(
        Array.from({ length: total }, (...[, index]) => {
          const weekStart = new Date(start);
          weekStart.setUTCDate(weekStart.getUTCDate() + index * 7);
          const weekEnd = new Date(weekStart);
          weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
          const submittedAt = new Date(weekEnd);
          submittedAt.setUTCDate(submittedAt.getUTCDate() + 1);

          return {
            placementId: placement.id,
            slug: `war-page-${String(index + 1).padStart(2, "0")}`,
            status: "submitted" as const,
            studentId: student.id,
            submittedAt,
            summary: "",
            weekEndDate: weekEnd.toISOString().slice(0, 10),
            weekStartDate: weekStart.toISOString().slice(0, 10),
          };
        })
      );

      const actor = base.adviser;
      const full = await run(listWarQueue({ actor }));
      const first = await run(listWarQueue({ actor, limit: 10, offset: 0 }));
      const second = await run(listWarQueue({ actor, limit: 10, offset: 10 }));
      const third = await run(listWarQueue({ actor, limit: 10, offset: 20 }));
      const beyond = await run(listWarQueue({ actor, limit: 10, offset: 30 }));

      const studentFirst = await run(
        listWarQueue({ actor: student.actor, limit: 10, offset: 0 })
      );

      expect({
        beyond: beyond.length,
        fullIds: full.map((row) => row.id),
        first,
        secondIds: second.map((row) => row.id),
        studentIds: studentFirst.map((row) => row.id),
        thirdIds: third.map((row) => row.id),
      }).toStrictEqual({
        beyond: 0,
        fullIds: full.map((row) => row.id),
        first: full.slice(0, 10),
        secondIds: full.slice(10, 20).map((row) => row.id),
        studentIds: full.slice(0, 10).map((row) => row.id),
        thirdIds: full.slice(20).map((row) => row.id),
      });
      expect(full).toHaveLength(total);
      expect(second).toHaveLength(10);
      expect(third).toHaveLength(5);
    });
  });
});
