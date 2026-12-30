import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";

import type { Actor } from "@catalyst-v2/core/identity";
import type {
  StudentWarWeekReady,
  StudentWarWeekView,
} from "@catalyst-v2/core/ojt-records";
import {
  reviewCompletion,
  exportEvaluationReport,
  readPef,
  readNarrativeReview,
  reviewNarrative,
  saveNarrativeDraft,
  submitNarrativeReport,
  recordPef,
  openPefForm,
  openPefScan,
  recordCertificateReceipt,
  readStudentOjtRecordDetail,
  confirmMoaCoverage,
  createPlacementHold,
  decideOvertimeAuthorization,
  decideWar,
  decideWarBatch,
  listMoaCoverages,
  listMoaProposals,
  listOvertimeAuthorizations,
  listPlacementHolds,
  listSharedMoaCoverages,
  readRepresentativeInternSummaries,
  readAdviserWorkSummaries,
  readPlacementWorkSummary,
  readPlacementProgress,
  readStudentLedger,
  readStudentWarWeek,
  reconcilePlacementCreditRelease,
  saveJournalNote,
  releasePlacementHold,
  reopenWar,
  reviewMoaProposal,
  saveStudentLedger,
  saveStudentWarDraft,
  saveTimeRecord,
  submitMoaProposal,
  submitOvertimeAuthorization,
  submitStudentWarReport,
  submitTimeRecord,
} from "@catalyst-v2/core/ojt-records";
import {
  listOjtTemplates,
  openOjtTemplate,
  publishOjtTemplate,
} from "@catalyst-v2/core/placements";
import {
  configureRequirementSubmissionMode,
  recordRequirementPhysicalReceipt,
  reviewRequirementSubmission,
  saveRequirementDraft,
  submitRequirement,
} from "@catalyst-v2/core/requirements";
import type { Database } from "@catalyst-v2/db";
import type { PlacementStatus } from "@catalyst-v2/db/generated";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";
import type { TestSuite } from "./harness";
import { listStudentRequirementsView } from "./requirements-view-support";

interface BaseSeed {
  readonly adviser: Actor;
  readonly adviserId: bigint;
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
    abbreviation: "BSIS",
    institutionId: institution,
    name: "BS Information Systems",
    ojtStartYear: 4,
    requiredHoursDefault: 486,
    slug: "bsis",
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIS 4-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "bsis-4a",
    termId: term.id,
    yearLevel: 4,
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
    } satisfies Actor,
    adviserId: adviserUser.id,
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
    yearLevel: 4,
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

interface PlacementOverrides {
  readonly confirmedAt?: string;
  readonly creditCeilingHoursSnapshot?: number | null;
  readonly officialStartDate?: string | null;
  readonly pefThresholdHoursSnapshot?: number | null;
  readonly requiredHoursSnapshot?: number;
  readonly source?: "internal" | "external";
  readonly status?: PlacementStatus;
}

const officialStartDateOf = (value: string | null | undefined) => {
  if (value === undefined) {
    return new Date("2026-11-02T00:00:00.000Z");
  }

  if (value === null) {
    return null;
  }

  return new Date(`${value}T00:00:00.000Z`);
};

const makePlacement = async (
  db: Database,
  base: BaseSeed,
  student: { enrollmentId: bigint; id: bigint },
  overrides: PlacementOverrides & { readonly slug: string }
) =>
  await db.orm.public.Placement.create({
    adviserId: base.adviserId,
    companyId: base.companyId,
    confirmedAt: new Date(
      `${overrides.confirmedAt ?? "2026-11-01"}T00:00:00.000Z`
    ),
    creditCeilingHoursSnapshot: overrides.creditCeilingHoursSnapshot ?? 500,
    enrollmentId: student.enrollmentId,
    officialStartDate: officialStartDateOf(overrides.officialStartDate),
    pefThresholdHoursSnapshot: overrides.pefThresholdHoursSnapshot ?? 430,
    positionTitle: "OJT Intern",
    programId: base.programId,
    requiredHoursSnapshot: overrides.requiredHoursSnapshot ?? 486,
    schedule: "Monday to Friday 8:00 AM to 5:00 PM",
    sectionId: base.sectionId,
    slug: overrides.slug,
    source: overrides.source ?? "internal",
    status: overrides.status ?? "active",
    studentId: student.id,
  });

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

const makeRequirement = async (
  db: Database,
  base: BaseSeed,
  input: {
    mode?: "physical" | "digital" | "both" | "either";
    name: string;
    slug: string;
  }
) =>
  await db.orm.public.Requirement.create({
    allowedFileFormats: "pdf",
    createdById: base.adviserId,
    instructions: "Submit the required school document.",
    isCurrent: true,
    isRequired: true,
    name: input.name,
    scopeProgramId: base.programId,
    scopeSectionId: base.sectionId,
    scopeTermId: base.termId,
    scopeYearLevel: 4,
    slug: input.slug,
    stage: "pre_deployment",
    submissionMode: input.mode ?? "digital",
    versionNo: 1,
  });

const makeInitialRequirements = async (db: Database, base: BaseSeed) => {
  const acceptance = await makeRequirement(db, base, {
    name: "Company Acceptance Form",
    slug: "company-acceptance-form",
  });

  const moa = await makeRequirement(db, base, {
    name: "Memorandum of Agreement (MOA)",
    slug: "moa",
  });

  const scr = await makeRequirement(db, base, {
    name: "Statement of Co-Responsibility (SCR)",
    slug: "scr",
  });

  const validIds = await makeRequirement(db, base, {
    name: "Valid IDs (student and parent or guardian)",
    slug: "valid-ids",
  });

  const com = await makeRequirement(db, base, {
    name: "Certificate of Matriculation (COM)",
    slug: "com",
  });

  return { acceptance, com, moa, scr, validIds };
};

const waiveInitialRequirement = async (
  db: Database,
  base: BaseSeed,
  placement: { readonly id: bigint },
  student: { readonly id: bigint },
  slug = "waived-initial-requirement"
) => {
  const requirement = await makeRequirement(db, base, {
    name: `Mandatory Initial Requirement ${slug}`,
    slug: `${slug}-requirement`,
  });

  await db.orm.public.DocumentSubmission.create({
    placementId: placement.id,
    requirementId: requirement.id,
    slug: `${slug}-submission`,
    status: "waived",
    studentId: student.id,
  });
};

const confirmCoverageFor = async (
  run: TestSuite["run"],
  db: Database,
  base: BaseSeed,
  input: {
    readonly agreementReference: string;
    readonly coveredFrom: string;
    readonly coveredUntil: string | null;
    readonly fileSlug: string;
    readonly placementId: string;
    readonly studentId: bigint;
  }
) => {
  const file = await makeCleanFile(db, {
    fileName: `${input.fileSlug}.pdf`,
    slug: input.fileSlug,
    uploaderId: base.adviserId,
  });

  return await run(
    confirmMoaCoverage({
      actor: base.adviser,
      agreementReference: input.agreementReference,
      coveredFrom: input.coveredFrom,
      coveredUntil: input.coveredUntil,
      documentId: file.slug,
      notarized: true,
      placementId: input.placementId,
    })
  );
};

const signFileFor = (slug: string, bytes: Uint8Array) => {
  const storageKey = `test/${slug}.pdf`;

  return {
    checksumSha256: createHash("sha256").update(bytes).digest("hex"),
    fileName: `${slug}.pdf`,
    mimeType: "application/pdf",
    sizeBytes: bytes.byteLength,
    storageKey,
  };
};

const isReadyWeek = (week: StudentWarWeekView): week is StudentWarWeekReady =>
  week.kind === "ready";

const readyWeek = (week: StudentWarWeekView) => {
  if (!isReadyWeek(week)) {
    throw new TypeError("Expected the weekly report to be ready.");
  }

  return week;
};

const saveSimpleWorkDates = async (
  run: TestSuite["run"],
  actor: Actor,
  input: {
    dates: readonly string[];
    endTime: string;
    startTime?: string;
    weekendDates?: readonly string[];
  },
  index = 0
) => {
  const workDate = input.dates[index];

  if (workDate === undefined) {
    return;
  }

  await run(
    saveTimeRecord({
      actor,
      breakMinutes: 0,
      endTime: input.endTime,
      entryId: null,
      excessExplanation: null,
      intervals: [],
      mode: "simple",
      offScheduleExplanation:
        input.weekendDates?.includes(workDate) === true
          ? "Weekend duty requested by the host."
          : null,
      startTime: input.startTime ?? "09:00",
      workDate,
    })
  );
  await saveSimpleWorkDates(run, actor, input, index + 1);
};

const submitTestWeek = async (
  run: TestSuite["run"],
  db: Database,
  input: {
    readonly actor: Actor;
    readonly fileSlug: string;
    readonly correction?: boolean;
    readonly placementId: bigint;
    readonly weekStart: string;
    readonly workDates: readonly string[];
  }
) => {
  if (input.correction !== true) {
    await saveSimpleWorkDates(run, input.actor, {
      dates: input.workDates,
      endTime: "11:00",
    });

    const [firstWorkDate] = input.workDates;

    if (firstWorkDate === undefined) {
      throw new TypeError("Expected at least one work date.");
    }

    const firstRecord = await db.orm.public.TimeRecord.where({
      placementId: input.placementId,
      workDate: new Date(firstWorkDate).toISOString().slice(0, 10),
    }).firstOrThrow();

    await run(submitTimeRecord({ actor: input.actor, slug: firstRecord.slug }));
  }

  await run(
    saveStudentWarDraft({
      actor: input.actor,
      days: [
        ...input.workDates.map((workDate) => ({
          accomplishments: "Completed the daily work report.",
          workDate,
        })),
        {
          accomplishments: "",
          status: "day_off",
          workDate: input.weekStart,
        },
      ],
      weekStart: input.weekStart,
    })
  );

  const week = readyWeek(
    await run(
      readStudentWarWeek({
        actor: input.actor,
        copyJournalSlug: null,
        week: input.weekStart,
      })
    )
  );

  const signed = signFileFor(
    input.fileSlug,
    new Uint8Array(Buffer.from(`%PDF-1.4\n${input.fileSlug}\n%%EOF\n`))
  );

  await run(
    submitStudentWarReport({
      actor: input.actor,
      acknowledgment: true,
      contentHash: week.contentHash,
      file: {
        checksumSha256: signed.checksumSha256,
        fileName: signed.fileName,
        mimeType: signed.mimeType,
        sizeBytes: signed.sizeBytes,
        storageKey: signed.storageKey,
      },
      weekStart: input.weekStart,
    })
  );

  const report = await db.orm.public.WeeklyReport.where({
    placementId: input.placementId,
    weekStartDate: new Date(input.weekStart).toISOString().slice(0, 10),
  }).firstOrThrow();

  return { report, week };
};

describe("Phase 6 deployment and work records", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it.each(["internal", "external"] as const)(
    "confirms completion once and protects the %s history",
    async (source) => {
      await withTestDatabase(async ({ db, run }) => {
        const base = await seedBase(db);
        const student = await makeStudent(db, base);

        const placement = await makePlacement(db, base, student, {
          source,
          slug: "completion",
        });

        const placementId = placement.slug;
        const scope = { actor: base.adviser, placementId };

        const confirm = () =>
          reviewCompletion({ ...scope, decision: "complete" });

        const denied = await run(
          outcomeOf(
            reviewCompletion({
              actor: student.actor,
              placementId,
              decision: "complete",
            })
          )
        );

        const early = await run(outcomeOf(confirm()));
        expect([denied.code, early.code]).toStrictEqual([
          "FORBIDDEN",
          "CONFLICT",
        ]);
        await waiveInitialRequirement(db, base, placement, student);
        await confirmCoverageFor(run, db, base, {
          agreementReference: "COMPLETION",
          coveredFrom: "2026-11-01",
          coveredUntil: null,
          fileSlug: "complete-coverage",
          placementId,
          studentId: student.id,
        });
        await db.orm.public.Placement.where({ id: placement.id }).updateFirst({
          carryOverMinutes: 476 * 60,
          narrativeRecordedAt: new Date("2026-12-18T17:00:00Z"),
          narrativeApprovedAt: new Date("2026-12-21"),
          pefUnlockedAt: new Date(),
        });

        const { report } = await submitTestWeek(run, db, {
          actor: student.actor,
          placementId: placement.id,
          fileSlug: "accepted-war",
          weekStart: "2026-12-06",
          workDates: [
            "2026-12-07",
            "2026-12-08",
            "2026-12-09",
            "2026-12-10",
            "2026-12-11",
          ],
        });

        await run(
          decideWar({
            ...scope,
            decision: "record",
            recordedMinutes: 600,
            submissionId: report.slug,
          })
        );
        await db.orm.public.PefEvent.createAll(
          ["sign", "upload", "score"].map((kind) => ({
            placementId: placement.id,
            kind,
            score: kind === "score" ? 90 : null,
            storageKey: kind === "upload" ? "scan.pdf" : null,
          }))
        );
        await run(
          recordCertificateReceipt({
            ...scope,
            physicalReceipt: true,
            certifiedHours: 486,
          })
        );

        const pending = await run(
          reviewCompletion({ ...scope, decision: "ledger" })
        );

        expect(pending.blockers).toStrictEqual([]);
        const accepted = await run(confirm());
        const retry = await run(confirm());

        const detail = await run(
          readStudentOjtRecordDetail({
            actor: student.actor,
            placementSlug: placementId,
          })
        );

        expect([
          detail.completion.completed,
          detail.completion.officialCompletionDate,
          detail.completedAt,
          retry.completed,
        ]).toStrictEqual([
          true,
          "2026-12-19",
          accepted.completed,
          accepted.completed,
        ]);

        const reopened = await run(
          outcomeOf(
            reopenWar({
              actor: base.adviser,
              submissionId: report.slug,
              reason: "Change recorded hours.",
            })
          )
        );

        const pef = await run(readPef(scope));

        const score = await run(
          outcomeOf(
            recordPef({
              ...scope,
              version: pef.version,
              command: { kind: "score", signed: true, score: 94 },
            })
          )
        );

        const notice = await db.orm.public.Notification.where({
          recipientId: student.id,
          title: "Your Adviser confirmed OJT completion",
        }).firstOrThrow();

        const deliveries = await db.orm.public.Job.where({
          subjectId: notice.id,
          subjectType: "notification",
          jobType: "email_notification",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total);

        const notices = await db.orm.public.Notification.where({
          recipientId: student.id,
          title: notice.title,
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total);

        expect([reopened.code, score.code, notices, deliveries]).toStrictEqual([
          "CONFLICT",
          "CONFLICT",
          1,
          1,
        ]);
      });
    }
  );

  it.each([
    ["internal", 425],
    ["external", 425],
    ["internal", 480],
    ["external", 480],
    ["internal", 0],
    ["external", 0],
  ] as const)(
    "recalculates corrected WAR milestones on the %s path with %i prior hours",
    async (source, baseline) => {
      await withTestDatabase(async ({ db, run }) => {
        const base = await seedBase(db);
        const student = await makeStudent(db, base);

        const placement = await makePlacement(db, base, student, {
          source,
          slug: "correction",
          confirmedAt: "2026-09-01",
          officialStartDate: "2026-09-01",
        });

        const placementId = placement.slug;
        const adviser = { actor: base.adviser, placementId };
        const owner = { actor: student.actor, placementId };
        await waiveInitialRequirement(db, base, placement, student);
        await confirmCoverageFor(run, db, base, {
          agreementReference: "WAR-166",
          coveredFrom: "2026-09-01",
          coveredUntil: null,
          fileSlug: "correct-coverage",
          placementId,
          studentId: student.id,
        });

        const prior = async (hours: number) =>
          await db.orm.public.Placement.where({ id: placement.id }).updateFirst(
            { carryOverMinutes: hours * 60 }
          );

        const record = async (fileSlug: string) => {
          const { report } = await submitTestWeek(run, db, {
            actor: student.actor,
            correction: fileSlug !== "initial-week",
            placementId: placement.id,
            fileSlug,
            weekStart: "2026-12-06",
            workDates: [
              "2026-12-07",
              "2026-12-08",
              "2026-12-09",
              "2026-12-10",
              "2026-12-11",
            ],
          });

          await run(
            decideWar({
              ...adviser,
              decision: "record",
              submissionId: report.slug,
              recordedMinutes: 600,
            })
          );

          return report.slug;
        };

        const reopen = async (submissionId: string) =>
          await run(
            reopenWar({
              actor: base.adviser,
              submissionId,
              reason: "Correct the signed report.",
            })
          );

        const check = async (hours: number) => {
          const { credit } = await run(readPlacementWorkSummary(adviser));

          const detail = await run(
            readStudentOjtRecordDetail({
              actor: student.actor,
              placementSlug: placementId,
            })
          );

          expect([
            credit.officialMinutes,
            detail.hours.officialMinutes,
            detail.completion.targetReached,
            credit.pefUnlocked,
          ]).toStrictEqual([hours * 60, hours * 60, hours >= 486, true]);
        };

        await prior(baseline);
        const first = await record("initial-week");

        const verifyPef = async () => {
          await db.orm.public.Placement.where({ id: placement.id }).updateFirst(
            { pefUnlockedAt: null }
          );
          await check(435);
          await run(
            recordPef({ ...adviser, version: "", command: { kind: "sign" } })
          );
          const signed = await run(readPef(owner));
          await run(
            recordPef({
              ...owner,
              version: signed.version,
              command: {
                kind: "upload",
                sizeBytes: 32,
                storageKey: "pef/correct",
              },
            })
          );
          const scan = await run(readPef(adviser));
          await run(
            recordPef({
              ...adviser,
              version: scan.version,
              command: { kind: "score", signed: true, score: 91 },
            })
          );
          const scored = await run(readPef(owner));
          await reopen(first);
          await check(425);
          await expect(run(readPef(owner))).resolves.toStrictEqual(scored);
          await record("second-week");
          await check(435);

          const alerts = await db.orm.public.Notification.where({
            subjectSlug: placementId,
            recipientId: student.id,
            title: "Your Performance Evaluation Form is available",
          })
            .aggregate((a) => ({ total: a.count() }))
            .then((r) => r.total);

          expect(alerts).toBe(1);
        };

        const verifyReceipt = async () => {
          await run(reconcilePlacementCreditRelease(adviser));
          await check(490);
          await run(
            recordCertificateReceipt({
              ...adviser,
              physicalReceipt: true,
              certifiedHours: 490,
            })
          );

          const draft = await run(
            saveNarrativeDraft({
              ...owner,
              fileName: "final.pdf",
              sizeBytes: 500,
              storageKey: "test/final.pdf",
            })
          );

          await run(
            submitNarrativeReport({ ...owner, documentId: draft.documentId })
          );

          const review = async (action: "accept" | "record") =>
            await run(
              reviewNarrative({
                physicalRevision: 0,
                ...adviser,
                action,
                revision: 1,
                section: "",
                feedback: "",
                comments: "",
              })
            );

          await review("accept");
          await review("record");
          const receipt = await run(readNarrativeReview(adviser));
          await reopen(first);
          await check(480);
          const held = await run(readNarrativeReview(adviser));
          const summary = await run(readPlacementWorkSummary(adviser));
          expect([
            held.canReceive,
            held.recordedAt,
            held.history,
            summary.certificate.certifiedHours,
          ]).toStrictEqual([false, receipt.recordedAt, receipt.history, 490]);
          await record("third-week");
          await check(490);
          await expect(
            run(readNarrativeReview(adviser))
          ).resolves.toStrictEqual(receipt);
        };

        const verifyCeiling = async () => {
          await db.orm.public.TimeRecord.createAll(
            Array.from(Array.from({ length: 63 }).keys(), (index) => {
              const timeIn = new Date(Date.UTC(2026, 8, 1 + index, 1));

              return {
                placementId: placement.id,
                studentId: student.id,
                slug: `history-${String(index)}`,
                status: "approved" as const,
                breakMinutes: 0,
                renderedMinutes: 480,
                timeIn,
                timeOut: new Date(timeIn.getTime() + 28_800_000),
                workDate: timeIn,
              };
            })
          );
          await check(500);
          const { credit } = await run(readPlacementWorkSummary(adviser));
          expect([
            credit.actualMinutes,
            credit.excessMinutes,
            credit.progressPercent,
          ]).toStrictEqual([514 * 60, 14 * 60, 100]);
        };

        const scenarios = {
          425: verifyPef,
          480: verifyReceipt,
          0: verifyCeiling,
        };

        await scenarios[baseline]();
      });
    }
  );

  it.each(["internal", "external"] as const)(
    "preserves evaluated PEF scans and limits decisions and downloads on the %s path",
    async (source) => {
      await withTestDatabase(async ({ db, run }) => {
        const base = await seedBase(db);
        const student = await makeStudent(db, base);

        const placement = await makePlacement(db, base, student, {
          source,
          slug: "evaluation",
        });

        const placementId = placement.slug;
        const adviser = { actor: base.adviser, placementId };
        const owner = { actor: student.actor, placementId };

        const sign = () =>
          recordPef({ ...adviser, version: "", command: { kind: "sign" } });

        const upload = (version: string, key: string) =>
          recordPef({
            ...owner,
            version,
            command: { kind: "upload", sizeBytes: 32, storageKey: key },
          });

        const score = (version: string, value: number, signed = true) =>
          recordPef({
            ...adviser,
            version,
            command: { kind: "score", score: value, signed },
          });

        const early = await run(outcomeOf(sign()));
        await db.orm.public.Placement.where({ id: placement.id }).updateFirst({
          pefUnlockedAt: new Date(),
        });
        const unsigned = await run(outcomeOf(upload("", "pef/early")));
        await run(sign());
        const signed = await run(readPef(owner));
        const noScan = await run(outcomeOf(score(signed.version, 93)));
        expect([early.code, unsigned.code, noScan.code]).toStrictEqual([
          "CONFLICT",
          "VALIDATION",
          "VALIDATION",
        ]);
        await run(upload(signed.version, "pef/first"));
        const uploaded = await run(readPef(adviser));

        const missingRating = await run(
          outcomeOf(score(uploaded.version, 90, false))
        );

        const invalidScore = await run(outcomeOf(score(uploaded.version, 101)));

        const studentEdit = await run(
          outcomeOf(
            recordPef({
              ...owner,
              version: uploaded.version,
              command: { kind: "score", score: 95, signed: true },
            })
          )
        );

        const denyScan = (actor: Actor) =>
          outcomeOf(
            openPefScan({ actor, placementId, scanId: uploaded.version })
          );

        const wrongStudent = await run(
          denyScan({ ...student.actor, userId: base.adviser.userId })
        );

        const wrongAdviser = await run(
          denyScan({ ...base.adviser, userId: student.actor.userId })
        );

        expect([
          missingRating.code,
          invalidScore.code,
          studentEdit.code,
          wrongStudent.code,
          wrongAdviser.code,
        ]).toStrictEqual([
          "VALIDATION",
          "VALIDATION",
          "FORBIDDEN",
          "NOT_FOUND",
          "NOT_FOUND",
        ]);
        await run(
          recordPef({
            ...adviser,
            version: uploaded.version,
            command: {
              kind: "return",
              feedback: "Please include the signed page.",
            },
          })
        );
        const returned = await run(readPef(owner));
        expect(returned.feedback).toBe("Please include the signed page.");
        await run(upload(returned.version, "pef/second"));
        const revised = await run(readPef(adviser));
        const stale = await run(outcomeOf(score(uploaded.version, 95)));
        await run(score(revised.version, 92));
        const rated = await run(readPef(adviser));
        await run(score(rated.version, 93));
        const corrected = await run(readPef(owner));

        const first = await run(
          openPefScan({ ...owner, scanId: uploaded.version })
        );

        const second = await run(
          openPefScan({ ...adviser, scanId: revised.version })
        );

        const stored = await db.file.aggregate({
          where: { uploadedById: student.id, pefEvent: { isNot: null } },
          _sum: { sizeBytes: true },
        });

        expect([
          stored._sum.sizeBytes,
          uploaded.version === uploaded.scans[0]?.id,
          stale.code,
          first,
          second,
          corrected.scans.length,
          corrected.score,
        ]).toStrictEqual([
          64n,
          true,
          "VALIDATION",
          "pef/first",
          "pef/second",
          2,
          93,
        ]);
        await db.orm.public.Placement.where({ id: placement.id }).updateFirst({
          status: "completed",
          completedAt: new Date(),
        });
        const closed = await run(outcomeOf(score(corrected.version, 94)));
        await db.orm.public.AdviserAssignment.where({
          adviserId: base.adviserId,
        }).deleteAll();
        const revoked = await run(denyScan(base.adviser));
        expect([closed.code, revoked.code]).toStrictEqual([
          "CONFLICT",
          "NOT_FOUND",
        ]);
      });
    }
  );

  it.each(["internal", "external"] as const)(
    "opens the PEF once on the %s path and restricts company milestones",
    async (source) => {
      await withTestDatabase(async ({ db, run }) => {
        const base = await seedBase(db);
        const student = await makeStudent(db, base);

        const representative = await db.orm.public.User.create({
          email: "milestone@test.local",
          givenName: "Rina",
          name: "Rina Representative",
          role: "company_representative",
          slug: "milestone-representative",
          status: "active",
          surname: "Representative",
        });

        await db.orm.public.Company.where({ id: base.companyId }).updateFirst({
          employerUserId: representative.id,
        });

        const placement = await makePlacement(db, base, student, {
          source,
          slug: "placement-milestone",
        });

        const file = await makeCleanFile(db, {
          fileName: "printable-pef.pdf",
          slug: "printable-pef",
          uploaderId: base.adviserId,
        });

        const kind = "performance_evaluation_form";
        await run(
          publishOjtTemplate({
            actor: base.adviser,
            documentId: file.slug,
            instructions: "Print and obtain an Adviser signature.",
            kind,
            sectionCourseId: "assignment-records",
          })
        );
        const open = () => openOjtTemplate({ actor: student.actor, kind });

        const reconcile = async () =>
          await run(
            reconcilePlacementCreditRelease({
              actor: base.adviser,
              placementId: placement.slug,
            })
          );

        const credit = async (carryOverMinutes: number) =>
          await db.orm.public.Placement.where({ id: placement.id }).updateFirst(
            { carryOverMinutes }
          );

        await credit(430 * 60);
        const withheld = await run(outcomeOf(open()));
        await credit(430 * 60 - 1);
        await waiveInitialRequirement(
          db,
          base,
          placement,
          student,
          "milestone-waived"
        );
        await confirmCoverageFor(run, db, base, {
          agreementReference: "LCC-MOA-PEF",
          coveredFrom: "2026-11-01",
          coveredUntil: null,
          fileSlug: "milestone-coverage",
          placementId: placement.slug,
          studentId: student.id,
        });
        await db.orm.public.TimeRecord.create({
          breakMinutes: 0,
          placementId: placement.id,
          renderedMinutes: 480,
          slug: "pending-pef-time",
          status: "submitted",
          studentId: student.id,
          timeIn: new Date("2026-11-02T00:00:00Z"),
          timeOut: new Date("2026-11-02T08:00:00Z"),
          workDate: "2026-11-02",
        });
        const below = await reconcile();
        const pending = await run(outcomeOf(open()));
        expect([
          withheld.code,
          pending.code,
          below.officialMinutes,
        ]).toStrictEqual(["CONFLICT", "CONFLICT", 429 * 60 + 59]);
        await credit(430 * 60);
        await reconcile();
        const opened = await run(open());
        await credit(425 * 60);
        const retained = await run(open());
        expect([opened.fileName, retained.fileName]).toStrictEqual([
          "printable-pef.pdf",
          "printable-pef.pdf",
        ]);
        await credit(486 * 60);
        await reconcile();
        await reconcile();

        const notices = await db.orm.public.Notification.where({
          subjectSlug: placement.slug,
          notificationType: "completion",
        })
          .orderBy((x) => x.id.asc())
          .all();

        expect(
          notices.filter(
            (row) =>
              row.recipientId === student.id &&
              row.title.includes("Performance Evaluation Form")
          )
        ).toHaveLength(1);

        const milestones = notices
          .filter((row) => row.recipientId === representative.id)
          .map((row) => row.body?.match(/\d+ official hours/u)?.[0]);

        expect(milestones).toStrictEqual(
          source === "internal"
            ? ["430 official hours", "486 official hours"]
            : []
        );
      });
    }
  );

  it("denies Admin individual PEF and MOA access and rechecks active Adviser assignment scope", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const placement = await makePlacement(db, base, student, {
        slug: "permission-scope",
      });

      const placementId = placement.slug;
      const adviser = { actor: base.adviser, placementId };
      const scanId = "11111111-1111-4111-8111-111111111111";

      await db.pefEvent.create({
        data: {
          kind: "upload",
          placementId: placement.id,
          slug: scanId,
          storageKey: "pef/scope-scan",
        },
      });

      const moaFile = await makeCleanFile(db, {
        fileName: "scope-moa.pdf",
        slug: "scope-moa-file",
        uploaderId: base.adviserId,
      });

      await run(
        confirmMoaCoverage({
          actor: base.adviser,
          agreementReference: "LCC-MOA-SCOPE",
          coveredFrom: "2026-11-01",
          coveredUntil: null,
          documentId: moaFile.slug,
          notarized: true,
          placementId,
        })
      );

      await run(
        submitMoaProposal({
          actor: student.actor,
          agreementReference: "LCC-MOA-PROPOSAL",
          kind: "company_terms",
          placementId,
          terms: "The company proposes revised training terms.",
        })
      );

      const adminUser = await db.user.findUniqueOrThrow({
        where: { slug: "test-admin" },
      });

      const admin: Actor = {
        assignmentId: adminUser.slug,
        role: "admin",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(adminUser.id),
      };

      const coverageResult = await run(
        listMoaCoverages({ actor: base.adviser, placementId })
      );

      const proposalResult = await run(
        listMoaProposals({ actor: base.adviser, placementId })
      );

      const sharedCoverageResult = await run(
        listSharedMoaCoverages({ actor: base.adviser })
      );

      const active = {
        coverageCount: coverageResult.length,
        proposalCount: proposalResult.length,
        scan: await run(openPefScan({ ...adviser, scanId })),
        sharedCount: sharedCoverageResult.length,
      };

      const adminExport = await run(
        outcomeOf(exportEvaluationReport({ actor: admin, kind: "masterlist" }))
      );

      const adminMoaCoverages = await run(
        outcomeOf(listMoaCoverages({ actor: admin, placementId }))
      );

      const adminMoaProposals = await run(
        outcomeOf(listMoaProposals({ actor: admin, placementId }))
      );

      const adminPef = await run(
        outcomeOf(readPef({ actor: admin, placementId }))
      );

      const adminPefForm = await run(
        outcomeOf(openPefForm({ actor: admin, placementId }))
      );

      const adminPefScan = await run(
        outcomeOf(openPefScan({ actor: admin, placementId, scanId }))
      );

      const adminProgress = await run(
        outcomeOf(readPlacementProgress({ actor: admin, placementId }))
      );

      const adminSharedMoa = await run(
        outcomeOf(listSharedMoaCoverages({ actor: admin }))
      );

      const adminDenials = {
        exportReport: adminExport.code,
        moaCoverages: adminMoaCoverages.code,
        moaProposals: adminMoaProposals.code,
        pef: adminPef.code,
        pefForm: adminPefForm.code,
        pefScan: adminPefScan.code,
        progress: adminProgress.code,
        sharedMoa: adminSharedMoa.code,
      };

      const nextTerm = await db.academicTerm.create({
        data: {
          academicYear: "2027-2028",
          code: "2027-1",
          endDate: new Date("2027-12-18"),
          institutionId: base.institutionId,
          name: "2027-2028 First Semester",
          semester: "first",
          slug: "2027-1-scope",
          startDate: new Date("2027-08-16"),
          status: "upcoming",
        },
      });

      await db.adviserAssignment.update({
        data: { termId: nextTerm.id },
        where: { slug: "assignment-records" },
      });

      const staleScope = {
        exportReport: await run(
          outcomeOf(
            exportEvaluationReport({ actor: base.adviser, kind: "masterlist" })
          )
        ),
        moaCoverages: await run(
          outcomeOf(listMoaCoverages({ actor: base.adviser, placementId }))
        ),
        moaProposals: await run(
          outcomeOf(listMoaProposals({ actor: base.adviser, placementId }))
        ),
        pef: await run(outcomeOf(readPef(adviser))),
        pefForm: await run(outcomeOf(openPefForm(adviser))),
        pefScan: await run(outcomeOf(openPefScan({ ...adviser, scanId }))),
        sharedMoa: await run(listSharedMoaCoverages({ actor: base.adviser })),
        summary: await run(outcomeOf(readPlacementWorkSummary(adviser))),
      };

      await db.adviserAssignment.update({
        data: { revokedAt: new Date(), termId: base.termId },
        where: { slug: "assignment-records" },
      });

      const revoked = {
        moaCoverages: await run(
          outcomeOf(listMoaCoverages({ actor: base.adviser, placementId }))
        ),
        moaDecision: await run(
          outcomeOf(
            confirmMoaCoverage({
              actor: base.adviser,
              agreementReference: "LCC-MOA-REVOKED",
              coveredFrom: "2026-12-20",
              documentId: moaFile.slug,
              notarized: true,
              placementId,
            })
          )
        ),
        pef: await run(outcomeOf(readPef(adviser))),
        pefForm: await run(outcomeOf(openPefForm(adviser))),
        pefScan: await run(outcomeOf(openPefScan({ ...adviser, scanId }))),
        sharedMoa: await run(listSharedMoaCoverages({ actor: base.adviser })),
        summary: await run(outcomeOf(readPlacementWorkSummary(adviser))),
      };

      expect({
        active,
        adminDenials,
        revoked: {
          moaCoverages: revoked.moaCoverages.code,
          moaDecision: revoked.moaDecision.code,
          pef: revoked.pef.code,
          pefForm: revoked.pefForm.code,
          pefScan: revoked.pefScan.code,
          sharedMoa: revoked.sharedMoa,
          summary: revoked.summary.code,
        },
        staleScope: {
          exportReport: staleScope.exportReport.code,
          moaCoverages: staleScope.moaCoverages.code,
          moaProposals: staleScope.moaProposals.code,
          pef: staleScope.pef.code,
          pefForm: staleScope.pefForm.code,
          pefScan: staleScope.pefScan.code,
          sharedMoa: staleScope.sharedMoa,
          summary: staleScope.summary.code,
        },
      }).toStrictEqual({
        active: {
          coverageCount: 1,
          proposalCount: 1,
          scan: "pef/scope-scan",
          sharedCount: 1,
        },
        adminDenials: {
          exportReport: "FORBIDDEN",
          moaCoverages: "FORBIDDEN",
          moaProposals: "FORBIDDEN",
          pef: "FORBIDDEN",
          pefForm: "FORBIDDEN",
          pefScan: "FORBIDDEN",
          progress: "FORBIDDEN",
          sharedMoa: "FORBIDDEN",
        },
        revoked: {
          moaCoverages: "NOT_FOUND",
          moaDecision: "NOT_FOUND",
          pef: "NOT_FOUND",
          pefForm: "NOT_FOUND",
          pefScan: "NOT_FOUND",
          sharedMoa: [],
          summary: "NOT_FOUND",
        },
        staleScope: {
          exportReport: "FORBIDDEN",
          moaCoverages: "NOT_FOUND",
          moaProposals: "NOT_FOUND",
          pef: "NOT_FOUND",
          pefForm: "NOT_FOUND",
          pefScan: "NOT_FOUND",
          sharedMoa: [],
          summary: "NOT_FOUND",
        },
      });
    });
  });

  it("exports assigned students without placements and rejects stale term access", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      await makeStudent(db, base);

      const input = {
        actor: base.adviser,
        kind: "placements",
        format: "csv",
        search: "without placement",
      };

      const report = await run(exportEvaluationReport(input));
      expect(Buffer.from(report.bytes).toString()).toContain("Mika Records");
      await db.orm.public.AdviserAssignment.where({
        adviserId: base.adviserId,
      }).updateAndCount({ revokedAt: new Date() });
      const denied = await run(outcomeOf(exportEvaluationReport(input)));
      expect(denied.code).toBe("FORBIDDEN");
    });
  });

  it.each([
    "masterlist",
    "placements",
    "requirements",
    "hours",
    "war",
    "overtime",
    "pef",
    "completion",
    "companies",
    "moa",
  ])("exports assigned %s in all manual formats", async (kind) => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const placement = await makePlacement(db, base, student, {
        slug: "assigned",
      });

      await db.orm.public.PefEvent.createAll([
        {
          placementId: placement.id,
          kind: "return",
          feedback: "Private evidence",
        },
        { placementId: placement.id, kind: "score", score: 92 },
      ]);
      const input = { actor: base.adviser, kind };

      const csv = await run(
        exportEvaluationReport({ ...input, format: "csv" })
      );

      const content = Buffer.from(csv.bytes).toString();
      expect(content).toContain("Mika Records");
      expect(content.includes('"92"')).toBe(
        ["pef", "masterlist"].includes(kind)
      );
      expect(content).not.toContain("Private evidence");

      const pdf = await run(
        exportEvaluationReport({ ...input, format: "pdf" })
      );

      expect(Buffer.from(pdf.bytes).subarray(0, 5).toString()).toBe("%PDF-");
      const excel = await run(exportEvaluationReport(input));
      const bytes = Buffer.from(excel.bytes);
      const sheet = "xl/worksheets/sheet1.xml";

      const xml = inflateRawSync(
        bytes.subarray(bytes.indexOf(sheet) + sheet.length)
      ).toString();

      await db.orm.public.AdviserAssignment.where({
        adviserId: base.adviserId,
      }).deleteAll();

      const stale = await run(
        outcomeOf(exportEvaluationReport({ ...input, format: "pdf" }))
      );

      const audit = await db.orm.public.AuditLog.where({
        actorId: base.adviserId,
        action: "report_export.read",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      expect({
        name: excel.filename,
        score: xml.includes(">92<"),
        privateEvidence: xml.includes("Private evidence"),
        stale: stale.code,
        audit,
      }).toStrictEqual({
        name: `${kind}.xlsx`,
        score: ["masterlist", "pef"].includes(kind),
        privateEvidence: false,
        stale: "FORBIDDEN",
        audit: 3,
      });
    });
  });

  it.each(["pef", "masterlist"])(
    "exports only the current score to the assigned Adviser in %s",
    async (kind) => {
      await withTestDatabase(async ({ db, run }) => {
        const base = await seedBase(db);
        const student = await makeStudent(db, base);

        const placement = await makePlacement(db, base, student, {
          slug: "scored-student",
        });

        await db.orm.public.PefEvent.createAll([
          {
            placementId: placement.id,
            kind: "return",
            feedback: "Confidential feedback",
          },
          { placementId: placement.id, kind: "score", score: 82 },
          { placementId: placement.id, kind: "score", score: 92 },
        ]);

        const denied = await run(
          outcomeOf(exportEvaluationReport({ actor: student.actor, kind }))
        );

        const result = await run(
          exportEvaluationReport({ actor: base.adviser, kind })
        );

        const bytes = Buffer.from(result.bytes);
        const sheet = "xl/worksheets/sheet1.xml";

        const xml = inflateRawSync(
          bytes.subarray(bytes.indexOf(sheet) + sheet.length)
        ).toString();

        expect(xml).toContain("Mika Records");
        expect(xml).toContain(">92<");
        expect(xml).not.toMatch(/>82<|Confidential feedback/u);
        await db.orm.public.AdviserAssignment.where({
          adviserId: base.adviserId,
        }).updateAndCount({ programId: null });

        const revoked = await run(
          outcomeOf(exportEvaluationReport({ actor: base.adviser, kind }))
        );

        expect([denied.code, revoked.code]).toStrictEqual([
          "FORBIDDEN",
          "FORBIDDEN",
        ]);
      });
    }
  );

  it.each(["internal", "external"] as const)(
    "verifies the physical certificate independently of official credit on the %s path",
    async (source) => {
      await withTestDatabase(async ({ db, run }) => {
        const base = await seedBase(db);
        const student = await makeStudent(db, base);

        const placement = await makePlacement(db, base, student, {
          source,
          slug: "certificate-placement",
        });

        const receipt = (
          certifiedHours: number,
          actor: Actor = base.adviser,
          physicalReceipt = true
        ) =>
          recordCertificateReceipt({
            actor,
            placementId: placement.slug,
            physicalReceipt,
            certifiedHours,
          });

        const setCredit = async (carryOverMinutes: number) =>
          await db.orm.public.Placement.where({ id: placement.id }).updateFirst(
            { carryOverMinutes }
          );

        await waiveInitialRequirement(
          db,
          base,
          placement,
          student,
          "certificate-waived"
        );
        await confirmCoverageFor(run, db, base, {
          agreementReference: "LCC-MOA-CERTIFICATE",
          coveredFrom: "2026-11-01",
          coveredUntil: null,
          fileSlug: "certificate-coverage",
          placementId: placement.slug,
          studentId: student.id,
        });
        await setCredit(486 * 60 - 1);
        const early = await run(outcomeOf(receipt(486)));
        await setCredit(486 * 60);

        const studentAttempt = await run(
          outcomeOf(receipt(486, student.actor))
        );

        const noPaper = await run(outcomeOf(receipt(486, base.adviser, false)));

        const otherAdviser = await db.orm.public.User.create({
          email: "other-certificate-adviser@test.local",
          givenName: "Jules",
          institutionId: base.institutionId,
          name: "Jules Adviser",
          role: "adviser",
          slug: "other-certificate-adviser",
          status: "active",
          surname: "Adviser",
        });

        const wrongAdviser = await run(
          outcomeOf(
            receipt(486, {
              ...base.adviser,
              assignmentId: otherAdviser.slug,
              userId: String(otherAdviser.id),
            })
          )
        );

        const summary = async () =>
          await run(
            readPlacementWorkSummary({
              actor: base.adviser,
              placementId: placement.slug,
            })
          );

        const before = await summary();

        expect({
          early: early.code,
          student: studentAttempt.code,
          noPaper: noPaper.code,
          otherAdviser: wrongAdviser.code,
          hours: before.certificate.certifiedHours,
        }).toStrictEqual({
          early: "CONFLICT",
          student: "FORBIDDEN",
          noPaper: "VALIDATION",
          otherAdviser: "NOT_FOUND",
          hours: null,
        });

        const recordAndRead = async (certifiedHours: number) => {
          const result = await run(receipt(certifiedHours));

          const detail = await run(
            readStudentOjtRecordDetail({
              actor: student.actor,
              placementSlug: placement.slug,
            })
          );

          return {
            certifiedHours: detail.certificateReceipt?.certifiedHours,
            satisfied: detail.certificateReceipt?.satisfied,
            adviserSatisfied: result.satisfied,
            completed: detail.completion.officialCompletionDate,
          };
        };

        expect([
          await recordAndRead(485),
          await recordAndRead(486),
          await recordAndRead(487),
        ]).toStrictEqual([
          {
            certifiedHours: 485,
            satisfied: false,
            adviserSatisfied: false,
            completed: null,
          },
          {
            certifiedHours: 486,
            satisfied: true,
            adviserSatisfied: true,
            completed: null,
          },
          {
            certifiedHours: 487,
            satisfied: true,
            adviserSatisfied: true,
            completed: null,
          },
        ]);

        await run(receipt(487));

        const after = await summary();

        expect(after).toMatchObject({
          credit: { officialMinutes: 486 * 60 },
          placement: { status: "active" },
          certificate: { certifiedHours: 487, satisfied: true },
        });
        await expect(
          db.orm.public.CertificateReceipt.where({ placementId: placement.id })
            .aggregate((a) => ({ total: a.count() }))
            .then((r) => r.total)
        ).resolves.toBe(3);
        await db.orm.public.Placement.where({ id: placement.id }).updateFirst({
          status: "completed",
        });

        const closed = await run(outcomeOf(receipt(485)));

        expect(closed.code).toBe("CONFLICT");
      });
    }
  );

  it("delivers forms and confirms linked notarized MOA coverage across starts and expiry", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const secondStudent = await makeStudent(db, base, {
        email: "student-two@test.local",
        enrollmentSlug: "enrollment-two",
        slug: "student-two",
        studentCode: "20260090",
      });

      const firstPlacement = await makePlacement(db, base, student, {
        confirmedAt: "2026-11-01",
        officialStartDate: "2026-11-02",
        slug: "placement-moa-first",
      });

      const secondPlacement = await makePlacement(db, base, secondStudent, {
        confirmedAt: "2026-11-01",
        officialStartDate: null,
        slug: "placement-moa-second",
      });

      const moaFile = await makeCleanFile(db, {
        fileName: "notarized-moa.pdf",
        slug: "shared-moa-file",
        uploaderId: base.adviserId,
      });

      const firstCoverage = await run(
        confirmMoaCoverage({
          actor: base.adviser,
          agreementReference: "LCC-MOA-2026-001",
          coveredFrom: "2026-11-01",
          coveredUntil: "2026-11-15",
          documentId: moaFile.slug,
          notarized: true,
          placementId: firstPlacement.slug,
        })
      );

      const secondCoverage = await run(
        confirmMoaCoverage({
          actor: base.adviser,
          agreementReference: "LCC-MOA-2026-001",
          coveredFrom: "2026-11-01",
          coveredUntil: "2026-11-15",
          documentId: moaFile.slug,
          notarized: true,
          placementId: secondPlacement.slug,
        })
      );

      const otherAdviser = await db.orm.public.User.create({
        email: "other-moa-adviser@test.local",
        givenName: "Owen",
        institutionId: BigInt(base.institutionSlugId),
        name: "Owen Adviser",
        role: "adviser",
        slug: "other-moa-adviser",
        status: "active",
        surname: "Adviser",
      });

      const otherAdviserActor: Actor = {
        assignmentId: otherAdviser.slug,
        role: "adviser",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(otherAdviser.id),
      };

      await db.orm.public.AdviserAssignment.create({
        adviserId: otherAdviser.id,
        assignedById: base.adviserId,
        programId: base.programId,
        sectionId: base.sectionId,
        slug: "assignment-other-moa",
        termId: base.termId,
      });

      const sharedDirectory = await run(
        listSharedMoaCoverages({ actor: otherAdviserActor })
      );

      const otherFolderDenied = await run(
        outcomeOf(
          readPlacementWorkSummary({
            actor: otherAdviserActor,
            placementId: firstPlacement.slug,
          })
        )
      );

      const continuingSummary = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: firstPlacement.slug,
        })
      );

      const newStarterBefore = await run(
        readPlacementWorkSummary({
          actor: secondStudent.actor,
          placementId: secondPlacement.slug,
        })
      );

      await run(
        confirmMoaCoverage({
          actor: base.adviser,
          agreementReference: "LCC-MOA-2026-001",
          coveredFrom: "2026-12-20",
          coveredUntil: null,
          documentId: moaFile.slug,
          notarized: true,
          placementId: secondPlacement.slug,
        })
      );

      const newStarterAfter = await run(
        readPlacementWorkSummary({
          actor: secondStudent.actor,
          placementId: secondPlacement.slug,
        })
      );

      const auditor = await db.orm.public.User.create({
        email: "auditor-moa@test.local",
        givenName: "Ava",
        institutionId: BigInt(base.institutionSlugId),
        name: "Ava Auditor",
        role: "auditor",
        slug: "auditor-moa",
        status: "active",
        surname: "Auditor",
      });

      const auditorActor: Actor = {
        assignmentId: auditor.slug,
        role: "auditor",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(auditor.id),
      };

      const auditorDecision = await run(
        outcomeOf(
          confirmMoaCoverage({
            actor: auditorActor,
            agreementReference: "AUDITOR-NO",
            coveredFrom: "2026-11-01",
            placementId: firstPlacement.slug,
            notarized: true,
          })
        )
      );

      const auditorCoverageList = await run(
        listMoaCoverages({
          actor: auditorActor,
          placementId: firstPlacement.slug,
        })
      );

      const templateFile = await makeCleanFile(db, {
        fileName: "endorsement-template.pdf",
        slug: "endorsement-template",
        uploaderId: base.adviserId,
      });

      const published = await run(
        publishOjtTemplate({
          actor: base.adviser,
          documentId: templateFile.slug,
          instructions: "Use this school endorsement template.",
          kind: "endorsement_letter",
          sectionCourseId: "assignment-records",
        })
      );

      const templates = await run(listOjtTemplates({ actor: student.actor }));

      const openedTemplate = await run(
        openOjtTemplate({ actor: student.actor, kind: "endorsement_letter" })
      );

      const coverageAudits = await db.orm.public.AuditLog.where({
        action: "moa.coverage_confirm",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const coverageNotices = await db.orm.public.Notification.where({
        notificationType: "deployment",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      expect({
        auditorCoverageList: auditorCoverageList.map(
          (row) => row.agreementReference
        ),
        auditorDecision: auditorDecision.code,
        otherFolderDenied: otherFolderDenied.code,
        sharedDirectory: {
          companyName: sharedDirectory[0]?.companyName,
          coveredFrom: sharedDirectory[0]?.coveredFrom,
          notarized: sharedDirectory[0]?.notarized,
          rows: sharedDirectory.length,
          status: sharedDirectory[0]?.status,
          verifiedByName: sharedDirectory[0]?.verifiedByName,
        },
        continuingCanRecord: continuingSummary.canRecord,
        coverageAudits,
        coverageNotices,
        firstCoverage: {
          agreementReference: firstCoverage.agreementReference,
          coveredUntil: firstCoverage.coveredUntil,
          notarized: firstCoverage.notarized,
        },
        newStarterAfter: {
          canRecord: newStarterAfter.canRecord,
          reason: newStarterAfter.blockedReason,
        },
        newStarterBefore: {
          blockedReason: newStarterBefore.blockedReason,
          canRecord: newStarterBefore.canRecord,
        },
        openedTemplate: openedTemplate.fileName,
        published: published.label,
        secondCoverage: secondCoverage.agreementReference,
        templates: templates.map((row) => row.kind),
      }).toStrictEqual({
        auditorCoverageList: ["LCC-MOA-2026-001"],
        auditorDecision: "FORBIDDEN",
        otherFolderDenied: "NOT_FOUND",
        sharedDirectory: {
          companyName: "Records Company",
          coveredFrom: "2026-11-01",
          notarized: true,
          rows: 2,
          status: "active",
          verifiedByName: "Ada Adviser",
        },
        continuingCanRecord: true,
        coverageAudits: 3,
        coverageNotices: 3,
        firstCoverage: {
          agreementReference: "LCC-MOA-2026-001",
          coveredUntil: "2026-11-15",
          notarized: true,
        },
        newStarterAfter: {
          canRecord: true,
          reason: null,
        },
        newStarterBefore: {
          blockedReason:
            "Your adviser must confirm valid notarized MOA coverage for this date before you can record work.",
          canRecord: false,
        },
        openedTemplate: "endorsement-template.pdf",
        published: "General endorsement letter",
        secondCoverage: "LCC-MOA-2026-001",
        templates: ["endorsement_letter"],
      });
    });
  });

  it("accepts renewal coverage after official start and keeps MOA proposals non-covering until adviser review", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const proposalStudent = await makeStudent(db, base, {
        email: "student-proposal@test.local",
        enrollmentSlug: "enrollment-proposal",
        slug: "student-proposal",
        studentCode: "20260092",
      });

      const renewalPlacement = await makePlacement(db, base, student, {
        confirmedAt: "2026-11-01",
        officialStartDate: "2026-11-02",
        slug: "placement-renewal",
      });

      await confirmCoverageFor(run, db, base, {
        agreementReference: "LCC-MOA-START",
        coveredFrom: "2026-11-01",
        coveredUntil: "2026-11-15",
        fileSlug: "start-coverage-file",
        placementId: renewalPlacement.slug,
        studentId: student.id,
      });

      const renewal = await confirmCoverageFor(run, db, base, {
        agreementReference: "LCC-MOA-RENEWAL-AFTER-START",
        coveredFrom: "2026-12-20",
        coveredUntil: null,
        fileSlug: "after-start-coverage-file",
        placementId: renewalPlacement.slug,
        studentId: student.id,
      });

      const proposalPlacement = await makePlacement(db, base, proposalStudent, {
        confirmedAt: "2026-11-01",
        officialStartDate: null,
        slug: "placement-proposal",
        status: "pending_requirements",
      });

      const proposalFile = await makeCleanFile(db, {
        fileName: "proposed-moa.pdf",
        slug: "proposed-moa-file",
        uploaderId: proposalStudent.id,
      });

      const revisionProposal = await run(
        submitMoaProposal({
          actor: proposalStudent.actor,
          agreementReference: "LCC-MOA-PROPOSAL",
          documentId: proposalFile.slug,
          kind: "revision",
          placementId: proposalPlacement.slug,
          terms:
            "The company proposes a revised training schedule and supervision clause.",
        })
      );

      const companyProposal = await run(
        submitMoaProposal({
          actor: proposalStudent.actor,
          kind: "company_terms",
          placementId: proposalPlacement.slug,
          terms:
            "The company requests its own liability and working-hours terms.",
        })
      );

      const proposalsBeforeReview = await run(
        listMoaProposals({
          actor: proposalStudent.actor,
          placementId: proposalPlacement.slug,
        })
      );

      const beforeReviewSummary = await run(
        readPlacementWorkSummary({
          actor: proposalStudent.actor,
          placementId: proposalPlacement.slug,
        })
      );

      const recordBeforeReview = await run(
        outcomeOf(
          saveTimeRecord({
            actor: proposalStudent.actor,
            breakMinutes: 0,
            endTime: "11:00",
            entryId: null,
            excessExplanation: null,
            intervals: [],
            mode: "simple",
            offScheduleExplanation: null,
            startTime: "09:00",
            workDate: "2026-12-21",
          })
        )
      );

      const agreementOnlyCoverage = await run(
        outcomeOf(
          confirmMoaCoverage({
            actor: base.adviser,
            agreementReference: "NO-SUPPORTING-FILE",
            coveredFrom: "2026-12-20",
            notarized: true,
            placementId: proposalPlacement.slug,
          })
        )
      );

      const unreviewedCoverage = await run(
        outcomeOf(
          confirmMoaCoverage({
            actor: base.adviser,
            coveredFrom: "2026-12-20",
            notarized: true,
            placementId: proposalPlacement.slug,
            proposalId: revisionProposal.slug,
          })
        )
      );

      const rejectWithoutReason = await run(
        outcomeOf(
          reviewMoaProposal({
            actor: base.adviser,
            decision: "reject",
            placementId: proposalPlacement.slug,
            proposalId: companyProposal.slug,
          })
        )
      );

      const rejected = await run(
        reviewMoaProposal({
          actor: base.adviser,
          decision: "reject",
          placementId: proposalPlacement.slug,
          proposalId: companyProposal.slug,
          reason: "The terms conflict with the school agreement.",
        })
      );

      const rejectedCoverage = await run(
        outcomeOf(
          confirmMoaCoverage({
            actor: base.adviser,
            coveredFrom: "2026-12-20",
            notarized: true,
            placementId: proposalPlacement.slug,
            proposalId: companyProposal.slug,
          })
        )
      );

      const approved = await run(
        reviewMoaProposal({
          actor: base.adviser,
          decision: "approve",
          placementId: proposalPlacement.slug,
          proposalId: revisionProposal.slug,
        })
      );

      const proposalsAfterReview = await run(
        listMoaProposals({
          actor: proposalStudent.actor,
          placementId: proposalPlacement.slug,
        })
      );

      const proposalCoverage = await run(
        confirmMoaCoverage({
          actor: base.adviser,
          coveredFrom: "2026-12-20",
          coveredUntil: null,
          notarized: true,
          placementId: proposalPlacement.slug,
          proposalId: revisionProposal.slug,
        })
      );

      const afterReviewSummary = await run(
        readPlacementWorkSummary({
          actor: proposalStudent.actor,
          placementId: proposalPlacement.slug,
        })
      );

      const recordAfterReview = await run(
        saveTimeRecord({
          actor: proposalStudent.actor,
          breakMinutes: 0,
          endTime: "11:00",
          entryId: null,
          excessExplanation: null,
          intervals: [],
          mode: "simple",
          offScheduleExplanation: null,
          startTime: "09:00",
          workDate: "2026-12-21",
        })
      );

      const statusById = new Map(
        proposalsAfterReview.map((row) => [row.slug, row] as const)
      );

      expect({
        afterReview: {
          canRecord: afterReviewSummary.canRecord,
          reason: afterReviewSummary.blockedReason,
          records: recordAfterReview.records.length,
        },
        agreementOnlyCoverage: agreementOnlyCoverage.code,
        approved: {
          reviewedByName: approved.reviewedByName,
          status: approved.status,
        },
        beforeReview: {
          canRecord: beforeReviewSummary.canRecord,
          proposals: proposalsBeforeReview.length,
          reason: beforeReviewSummary.blockedReason,
          statuses: proposalsBeforeReview.map((row) => row.status),
        },
        rejected: {
          reason: rejected.reviewReason,
          status: rejected.status,
        },
        rejectedCoverage: rejectedCoverage.code,
        rejectWithoutReason: rejectWithoutReason.code,
        proposalCoverage: {
          agreementReference: proposalCoverage.agreementReference,
          proposalId: proposalCoverage.proposalId !== null,
        },
        proposalStatuses: {
          company: statusById.get(companyProposal.slug)?.status,
          revision: statusById.get(revisionProposal.slug)?.status,
        },
        recordBeforeReview: recordBeforeReview.code,
        renewal: {
          agreementReference: renewal.agreementReference,
          coveredFrom: renewal.coveredFrom,
          coveredUntil: renewal.coveredUntil,
        },
        unreviewedCoverage: unreviewedCoverage.code,
      }).toStrictEqual({
        afterReview: {
          canRecord: true,
          reason: null,
          records: 1,
        },
        agreementOnlyCoverage: "VALIDATION",
        approved: {
          reviewedByName: "Ada Adviser",
          status: "approved",
        },
        beforeReview: {
          canRecord: false,
          proposals: 2,
          reason:
            "Your adviser must confirm valid notarized MOA coverage for this date before you can record work.",
          statuses: ["submitted", "submitted"],
        },
        rejected: {
          reason: "The terms conflict with the school agreement.",
          status: "rejected",
        },
        rejectedCoverage: "CONFLICT",
        rejectWithoutReason: "VALIDATION",
        proposalCoverage: {
          agreementReference: "LCC-MOA-PROPOSAL",
          proposalId: true,
        },
        proposalStatuses: {
          company: "rejected",
          revision: "approved",
        },
        recordBeforeReview: "CONFLICT",
        renewal: {
          agreementReference: "LCC-MOA-RENEWAL-AFTER-START",
          coveredFrom: "2026-12-20",
          coveredUntil: null,
        },
        unreviewedCoverage: "CONFLICT",
      });
    });
  });

  it("checks the five initial requirements under all four modes and holds credit until clearance", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);
      await makeInitialRequirements(db, base);

      const placement = await makePlacement(db, base, student, {
        confirmedAt: "2026-11-01",
        officialStartDate: null,
        slug: "placement-modes",
        status: "pending_requirements",
      });

      await run(
        configureRequirementSubmissionMode({
          actor: base.adviser,
          mode: "both",
          requirementSlug: "moa",
        })
      );
      await run(
        configureRequirementSubmissionMode({
          actor: base.adviser,
          mode: "either",
          requirementSlug: "scr",
        })
      );
      await run(
        configureRequirementSubmissionMode({
          actor: base.adviser,
          mode: "physical",
          requirementSlug: "valid-ids",
        })
      );

      await confirmCoverageFor(run, db, base, {
        agreementReference: "LCC-MOA-2026-001",
        coveredFrom: "2026-12-20",
        coveredUntil: null,
        fileSlug: "modes-coverage-file",
        placementId: placement.slug,
        studentId: student.id,
      });

      const savedTime = await run(
        saveTimeRecord({
          actor: student.actor,
          breakMinutes: 60,
          endTime: "18:00",
          entryId: null,
          excessExplanation: null,
          intervals: [],
          mode: "simple",
          offScheduleExplanation: null,
          startTime: "09:00",
          workDate: "2026-12-25",
        })
      );

      await db.orm.public.TimeRecord.where({
        slug: savedTime.records[0]?.slug ?? "",
      }).updateFirst({ renderedMinutes: 480, status: "approved" });

      const withheld = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const folderState = async () => {
        const view = await run(
          listStudentRequirementsView({ actor: student.actor })
        );

        return {
          missingLabels: view.initialFolder.missingLabels.toSorted(),
          readyCount: view.initialFolder.readyCount,
        };
      };

      const approveDigital = async (requirementSlug: string) => {
        const file = await makeCleanFile(db, {
          fileName: `${requirementSlug}.pdf`,
          slug: `${requirementSlug}-upload`,
          uploaderId: student.id,
        });

        await run(
          saveRequirementDraft({
            actor: student.actor,
            documentId: file.slug,
            requirementSlug,
          })
        );
        await run(
          submitRequirement({
            actor: student.actor,
            requirementSlug,
          })
        );

        return await run(
          reviewRequirementSubmission({
            actor: base.adviser,
            decision: "approve",
            placementSlug: placement.slug,
            requirementSlug,
          })
        );
      };

      const initialFolder = await folderState();

      await approveDigital("company-acceptance-form");
      await approveDigital("moa");
      await approveDigital("scr");
      const digitalFolder = await folderState();

      const scrPhysicalAllowed = await run(
        recordRequirementPhysicalReceipt({
          actor: base.adviser,
          note: "Seen in the folder.",
          placementSlug: placement.slug,
          requirementSlug: "valid-ids",
        })
      );

      const physicalFolder = await folderState();

      const moaAfterDigital = await db.orm.public.DocumentSubmission.where({
        placementId: placement.id,
      })
        .where((x) => x.requirement.some((r) => r.slug.eq("moa")))
        .firstOrThrow();

      const beforeLastItem = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const digitalPhysicalRejected = await run(
        outcomeOf(
          recordRequirementPhysicalReceipt({
            actor: base.adviser,
            placementSlug: placement.slug,
            requirementSlug: "company-acceptance-form",
          })
        )
      );

      const moaReceipt = await run(
        recordRequirementPhysicalReceipt({
          actor: base.adviser,
          note: "Original notarized copy checked.",
          placementSlug: placement.slug,
          requirementSlug: "moa",
        })
      );

      const bothFolder = await folderState();

      const comApproval = await approveDigital("com");
      const completeFolder = await folderState();

      const released = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const secondReconcile = await run(
        reconcilePlacementCreditRelease({
          actor: base.adviser,
          placementId: placement.slug,
        })
      );

      const releaseAudits = await db.orm.public.AuditLog.where({
        action: "placement.credit_release",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const releaseNotices = await db.orm.public.Notification.where({
        notificationType: "completion",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const placementAfter = await db.orm.public.Placement.where({
        id: placement.id,
      }).firstOrThrow();

      expect({
        beforeLastItem: {
          creditWithheldMinutes: beforeLastItem.credit.creditWithheldMinutes,
          officialMinutes: beforeLastItem.credit.officialMinutes,
        },
        bothFolder,
        comApproval: comApproval.status,
        completeFolder,
        digitalFolder,
        digitalPhysicalRejected: digitalPhysicalRejected.code,
        initialFolder,
        moaAfterDigital: moaAfterDigital.status,
        moaReceipt: moaReceipt.status,
        physicalFolder,
        placementReleased: placementAfter.creditReleasedAt !== null,
        releaseAudits,
        releaseNotices,
        released: {
          creditWithheldMinutes: released.credit.creditWithheldMinutes,
          officialMinutes: released.credit.officialMinutes,
          progressPercent: released.credit.progressPercent,
        },
        scrPhysicalAllowed: scrPhysicalAllowed.status,
        secondReconcile: secondReconcile.released,
        withheld: {
          creditWithheldMinutes: withheld.credit.creditWithheldMinutes,
          officialMinutes: withheld.credit.officialMinutes,
        },
      }).toStrictEqual({
        beforeLastItem: {
          creditWithheldMinutes: 480,
          officialMinutes: 0,
        },
        bothFolder: {
          missingLabels: ["Certificate of Matriculation (COM)"],
          readyCount: 4,
        },
        comApproval: "approved",
        completeFolder: {
          missingLabels: [],
          readyCount: 5,
        },
        digitalFolder: {
          missingLabels: [
            "Certificate of Matriculation (COM)",
            "Memorandum of Agreement (MOA)",
            "Valid IDs (student and parent or guardian)",
          ],
          readyCount: 2,
        },
        digitalPhysicalRejected: "CONFLICT",
        initialFolder: {
          missingLabels: [
            "Certificate of Matriculation (COM)",
            "Company Acceptance Form",
            "Memorandum of Agreement (MOA)",
            "Statement of Co-Responsibility (SCR)",
            "Valid IDs (student and parent or guardian)",
          ],
          readyCount: 0,
        },
        moaAfterDigital: "under_review",
        moaReceipt: "approved",
        physicalFolder: {
          missingLabels: [
            "Certificate of Matriculation (COM)",
            "Memorandum of Agreement (MOA)",
          ],
          readyCount: 3,
        },
        placementReleased: true,
        releaseAudits: 1,
        releaseNotices: 1,
        released: {
          creditWithheldMinutes: 0,
          officialMinutes: 480,
          progressPercent: 1.65,
        },
        scrPhysicalAllowed: "approved",
        secondReconcile: false,
        withheld: {
          creditWithheldMinutes: 480,
          officialMinutes: 0,
        },
      });
    });
  });

  it("verifies Sunday-rest rules, partial weeks, Ledger output and immutable signed WAR versions", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const placement = await makePlacement(db, base, student, {
        confirmedAt: "2026-11-01",
        officialStartDate: "2026-11-01",
        slug: "placement-work-rules",
      });

      await confirmCoverageFor(run, db, base, {
        agreementReference: "LCC-MOA-WORK-RULES",
        coveredFrom: "2026-11-01",
        coveredUntil: null,
        fileSlug: "work-rules-coverage-file",
        placementId: placement.slug,
        studentId: student.id,
      });
      await waiveInitialRequirement(db, base, placement, student);

      await run(
        saveJournalNote({
          actor: student.actor,
          body: "Private journal text that must never appear in a report.",
          entryDate: "2026-12-07",
        })
      );

      const workDates = [
        "2026-12-07",
        "2026-12-08",
        "2026-12-09",
        "2026-12-10",
        "2026-12-11",
      ];

      await saveSimpleWorkDates(run, student.actor, {
        dates: workDates,
        endTime: "11:00",
      });

      const firstMonday = await db.orm.public.TimeRecord.where({
        placementId: placement.id,
        workDate: "2026-12-07",
      }).firstOrThrow();

      await run(
        submitTimeRecord({ actor: student.actor, slug: firstMonday.slug })
      );

      await run(
        saveStudentWarDraft({
          actor: student.actor,
          days: [
            ...workDates.map((workDate) => ({
              accomplishments: "Prepared the weekly work summary.",
              workDate,
            })),
            { accomplishments: "", status: "day_off", workDate: "2026-12-12" },
          ],
          weekStart: "2026-12-06",
        })
      );

      const weekBeforeSubmit = readyWeek(
        await run(
          readStudentWarWeek({
            actor: student.actor,
            copyJournalSlug: null,
            week: "2026-12-06",
          })
        )
      );

      const firstSigned = signFileFor(
        "war-signed-one",
        new Uint8Array(Buffer.from("%PDF-1.4\nfirst signed\n%%EOF\n"))
      );

      const firstSubmitted = await run(
        submitStudentWarReport({
          actor: student.actor,
          acknowledgment: true,
          contentHash: weekBeforeSubmit.contentHash,
          file: {
            checksumSha256: firstSigned.checksumSha256,
            fileName: firstSigned.fileName,
            mimeType: firstSigned.mimeType,
            sizeBytes: firstSigned.sizeBytes,
            storageKey: firstSigned.storageKey,
          },
          weekStart: "2026-12-06",
        })
      );

      const firstReport = await db.orm.public.WeeklyReport.where({
        placementId: placement.id,
        weekStartDate: "2026-12-06",
      }).firstOrThrow();

      const firstDecision = await run(
        decideWar({
          actor: base.adviser,
          decision: "record",
          recordedMinutes: 600,
          submissionId: firstReport.slug,
        })
      );

      await run(
        reopenWar({
          actor: base.adviser,
          reason: "Correct the Friday accomplishment text.",
          submissionId: firstReport.slug,
        })
      );
      await run(
        saveStudentWarDraft({
          actor: student.actor,
          days: [
            ...workDates.map((workDate) => ({
              accomplishments: "Updated the weekly work summary.",
              workDate,
            })),
            { accomplishments: "", status: "day_off", workDate: "2026-12-12" },
          ],
          weekStart: "2026-12-06",
        })
      );

      const correctedWeek = readyWeek(
        await run(
          readStudentWarWeek({
            actor: student.actor,
            copyJournalSlug: null,
            week: "2026-12-06",
          })
        )
      );

      const secondSigned = signFileFor(
        "war-signed-two",
        new Uint8Array(Buffer.from("%PDF-1.4\nsecond signed\n%%EOF\n"))
      );

      await run(
        submitStudentWarReport({
          actor: student.actor,
          acknowledgment: true,
          contentHash: correctedWeek.contentHash,
          file: {
            checksumSha256: secondSigned.checksumSha256,
            fileName: secondSigned.fileName,
            mimeType: secondSigned.mimeType,
            sizeBytes: secondSigned.sizeBytes,
            storageKey: secondSigned.storageKey,
          },
          weekStart: "2026-12-06",
        })
      );
      await run(
        decideWar({
          actor: base.adviser,
          decision: "record",
          recordedMinutes: 600,
          submissionId: firstReport.slug,
        })
      );

      const versionRows = await db.orm.public.WeeklyReportVersion.where({
        reportId: firstReport.id,
      })
        .orderBy((x) => x.revision.asc())
        .all();

      const finalWeek = readyWeek(
        await run(
          readStudentWarWeek({
            actor: student.actor,
            copyJournalSlug: null,
            week: "2026-12-06",
          })
        )
      );

      const ledger = await run(
        readStudentLedger({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const savedLedger = await run(
        saveStudentLedger({
          actor: student.actor,
          departmentPeriods: [
            {
              department: "IT Support",
              endedOn: "2026-12-11",
              notes: null,
              startedOn: "2026-12-07",
            },
          ],
          placementId: placement.slug,
          privateDetails: "Handled service desk requests.",
        })
      );

      const ledgerAfterSave = await run(
        readStudentLedger({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const summaryAfterCorrection = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const sevenDayDates = [
        "2026-11-29",
        "2026-11-30",
        "2026-12-01",
        "2026-12-02",
        "2026-12-03",
        "2026-12-04",
        "2026-12-05",
      ];

      await saveSimpleWorkDates(run, student.actor, {
        dates: sevenDayDates,
        endTime: "10:00",
        weekendDates: ["2026-11-29", "2026-12-05"],
      });

      const firstSevenDay = await db.orm.public.TimeRecord.where({
        placementId: placement.id,
        workDate: "2026-11-29",
      }).firstOrThrow();

      await run(
        submitTimeRecord({
          actor: student.actor,
          slug: firstSevenDay.slug,
        })
      );
      await run(
        saveStudentWarDraft({
          actor: student.actor,
          days: sevenDayDates.map((workDate) => ({
            accomplishments: "Completed assigned tasks for the day.",
            status: "worked",
            workDate,
          })),
          weekStart: "2026-11-29",
        })
      );

      const sevenDayWeek = readyWeek(
        await run(
          readStudentWarWeek({
            actor: student.actor,
            copyJournalSlug: null,
            week: "2026-11-29",
          })
        )
      );

      const sevenDaySigned = signFileFor(
        "war-seven-days",
        new Uint8Array(Buffer.from("%PDF-1.4\nseven days\n%%EOF\n"))
      );

      await run(
        submitStudentWarReport({
          actor: student.actor,
          acknowledgment: true,
          contentHash: sevenDayWeek.contentHash,
          file: {
            checksumSha256: sevenDaySigned.checksumSha256,
            fileName: sevenDaySigned.fileName,
            mimeType: sevenDaySigned.mimeType,
            sizeBytes: sevenDaySigned.sizeBytes,
            storageKey: sevenDaySigned.storageKey,
          },
          weekStart: "2026-11-29",
        })
      );

      const sevenDayReport = await db.orm.public.WeeklyReport.where({
        placementId: placement.id,
        weekStartDate: "2026-11-29",
      }).firstOrThrow();

      const sevenDayBlocked = await run(
        outcomeOf(
          decideWar({
            actor: base.adviser,
            decision: "record",
            submissionId: sevenDayReport.slug,
          })
        )
      );

      const sevenDayResolved = await run(
        decideWar({
          actor: base.adviser,
          decision: "record",
          reason: "Adviser confirmed the seven-day duty exception.",
          submissionId: sevenDayReport.slug,
        })
      );

      await saveSimpleWorkDates(run, student.actor, {
        dates: ["2026-12-14"],
        endTime: "10:00",
      });

      const missingStatusWeek = readyWeek(
        await run(
          readStudentWarWeek({
            actor: student.actor,
            copyJournalSlug: null,
            week: "2026-12-13",
          })
        )
      );

      await run(
        saveStudentWarDraft({
          actor: student.actor,
          days: [
            {
              accomplishments: "Completed the Monday work summary.",
              status: "no_duty",
              workDate: "2026-12-14",
            },
          ],
          weekStart: "2026-12-13",
        })
      );

      const workedMarkedNoDuty = readyWeek(
        await run(
          readStudentWarWeek({
            actor: student.actor,
            copyJournalSlug: null,
            week: "2026-12-13",
          })
        )
      );

      await run(
        saveStudentWarDraft({
          actor: student.actor,
          days: [
            {
              accomplishments: "Completed the Monday work summary.",
              status: "worked",
              workDate: "2026-12-14",
            },
            {
              accomplishments: "",
              status: "day_off",
              workDate: "2026-12-19",
            },
          ],
          weekStart: "2026-12-13",
        })
      );

      const restWeekDayOff = readyWeek(
        await run(
          readStudentWarWeek({
            actor: student.actor,
            copyJournalSlug: null,
            week: "2026-12-13",
          })
        )
      );

      await run(
        saveStudentWarDraft({
          actor: student.actor,
          days: [
            {
              accomplishments: "Completed the Monday work summary.",
              status: "worked",
              workDate: "2026-12-14",
            },
            {
              accomplishments: "",
              status: "holiday",
              workDate: "2026-12-19",
            },
          ],
          weekStart: "2026-12-13",
        })
      );

      const restWeekHoliday = readyWeek(
        await run(
          readStudentWarWeek({
            actor: student.actor,
            copyJournalSlug: null,
            week: "2026-12-13",
          })
        )
      );

      await db.orm.public.TimeRecord.where({
        placementId: placement.id,
        workDate: "2026-12-14",
      }).updateAndCount({
        renderedMinutes: 90,
        timeOut: new Date("2026-12-14T10:30:00.000Z"),
      });

      const restWeekTimeChanged = readyWeek(
        await run(
          readStudentWarWeek({
            actor: student.actor,
            copyJournalSlug: null,
            week: "2026-12-13",
          })
        )
      );

      expect({
        contentHashChanges: {
          dayStatus: restWeekHoliday.contentHash !== restWeekDayOff.contentHash,
          timeChange:
            restWeekTimeChanged.contentHash !== restWeekHoliday.contentHash,
        },
        firstDecision: firstDecision.status,
        firstSubmitted: firstSubmitted.status,
        finalWeek: {
          historySubmits: finalWeek.history.filter(
            (entry) => entry.action === "weekly_report.submit"
          ).length,
          restProblem: finalWeek.restProblem,
          status: finalWeek.status,
        },
        ledger: {
          creditEffectMinutes: ledger.creditEffectMinutes,
          departmentPeriods: ledger.departmentPeriods,
          hasJournalSecret: ledger.text.includes(
            "Private journal text that must never appear in a report."
          ),
          hasNoPeriodsLine: ledger.text.includes(
            "Department periods: none recorded."
          ),
          hasStudent: ledger.text.includes("Mika Records"),
        },
        ledgerAfterSave: {
          creditEffectMinutes: ledgerAfterSave.creditEffectMinutes,
          departmentPeriods: ledgerAfterSave.departmentPeriods,
          details: ledgerAfterSave.privateDetails,
          hasPeriodLine: ledgerAfterSave.text.includes(
            "- IT Support: 2026-12-07 to 2026-12-11"
          ),
          hasPrivateDetails: ledgerAfterSave.text.includes(
            "Handled service desk requests."
          ),
        },
        restChecks: {
          missingStatus: missingStatusWeek.restProblem,
          noDutyOnWorkedDay: workedMarkedNoDuty.restProblem,
          dayOff: restWeekDayOff.restProblem,
          holiday: restWeekHoliday.restProblem,
          timeChangeRest: restWeekTimeChanged.restProblem,
        },
        savedLedgerPeriods: savedLedger.departmentPeriods,
        secondSummary: {
          actualMinutes: summaryAfterCorrection.credit.actualMinutes,
          officialMinutes: summaryAfterCorrection.credit.officialMinutes,
        },
        sevenDay: {
          blocked: sevenDayBlocked.code,
          restProblem: sevenDayWeek.restProblem,
          resolved: sevenDayResolved.status,
        },
        versions: versionRows.map((row) => row.revision),
      }).toStrictEqual({
        contentHashChanges: {
          dayStatus: true,
          timeChange: true,
        },
        firstDecision: "recorded",
        firstSubmitted: "submitted",
        finalWeek: {
          historySubmits: 2,
          restProblem: null,
          status: "approved",
        },
        ledger: {
          creditEffectMinutes: 0,
          departmentPeriods: [],
          hasJournalSecret: false,
          hasNoPeriodsLine: true,
          hasStudent: true,
        },
        ledgerAfterSave: {
          creditEffectMinutes: 0,
          departmentPeriods: [
            {
              department: "IT Support",
              endedOn: "2026-12-11",
              notes: null,
              startedOn: "2026-12-07",
            },
          ],
          details: "Handled service desk requests.",
          hasPeriodLine: true,
          hasPrivateDetails: true,
        },
        restChecks: {
          missingStatus: "war_rest_day_required",
          noDutyOnWorkedDay: "war_rest_day_required",
          dayOff: null,
          holiday: null,
          timeChangeRest: null,
        },
        savedLedgerPeriods: [
          {
            department: "IT Support",
            endedOn: "2026-12-11",
            notes: null,
            startedOn: "2026-12-07",
          },
        ],
        secondSummary: {
          actualMinutes: 600,
          officialMinutes: 600,
        },
        sevenDay: {
          blocked: "CONFLICT",
          restProblem: "war_rest_day_required",
          resolved: "recorded",
        },
        versions: [1, 2],
      });
    });
  });

  it("verifies Week 1 deployment, batch review and one-time credit release", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);
      await makeRequirement(db, base, {
        name: "Company Acceptance Form",
        slug: "company-acceptance-form",
      });

      const placement = await makePlacement(db, base, student, {
        confirmedAt: "2026-12-02",
        officialStartDate: null,
        slug: "placement-week-one",
        status: "pending_requirements",
      });

      await confirmCoverageFor(run, db, base, {
        agreementReference: "LCC-MOA-WEEK1",
        coveredFrom: "2026-12-01",
        coveredUntil: null,
        fileSlug: "week-one-coverage-file",
        placementId: placement.slug,
        studentId: student.id,
      });

      const savedTime = await run(
        saveTimeRecord({
          actor: student.actor,
          breakMinutes: 60,
          endTime: "17:00",
          entryId: null,
          excessExplanation: null,
          intervals: [],
          mode: "simple",
          offScheduleExplanation: null,
          startTime: "09:00",
          workDate: "2026-12-03",
        })
      );

      await run(
        submitTimeRecord({
          actor: student.actor,
          slug: savedTime.records[0]?.slug ?? "",
        })
      );
      await run(
        saveStudentWarDraft({
          actor: student.actor,
          days: [
            {
              accomplishments: "Oriented with the host team.",
              workDate: "2026-12-03",
            },
          ],
          weekStart: "2026-11-29",
        })
      );

      const firstWeek = await run(
        readStudentWarWeek({
          actor: student.actor,
          copyJournalSlug: null,
          week: "2026-11-29",
        })
      );

      if (firstWeek.kind !== "ready") {
        throw new TypeError("Expected Week 1 to be ready.");
      }

      const signed = signFileFor(
        "war-week-one",
        new Uint8Array(Buffer.from("%PDF-1.4\nweek one\n%%EOF\n"))
      );

      await run(
        submitStudentWarReport({
          actor: student.actor,
          acknowledgment: true,
          contentHash: firstWeek.contentHash,
          file: {
            checksumSha256: signed.checksumSha256,
            fileName: signed.fileName,
            mimeType: signed.mimeType,
            sizeBytes: signed.sizeBytes,
            storageKey: signed.storageKey,
          },
          weekStart: "2026-11-29",
        })
      );

      const weekReport = await db.orm.public.WeeklyReport.where({
        placementId: placement.id,
        weekStartDate: "2026-11-29",
      }).firstOrThrow();

      const printedTotalMismatch = await run(
        outcomeOf(
          decideWar({
            actor: base.adviser,
            decision: "record",
            recordedMinutes: 999,
            submissionId: weekReport.slug,
          })
        )
      );

      await run(
        decideWar({
          actor: base.adviser,
          decision: "record",
          submissionId: weekReport.slug,
        })
      );

      const placementAfterWeekOne = await db.orm.public.Placement.where({
        id: placement.id,
      }).firstOrThrow();

      const withheldSummary = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const acceptanceFile = await makeCleanFile(db, {
        fileName: "acceptance.pdf",
        slug: "acceptance-upload",
        uploaderId: student.id,
      });

      await run(
        saveRequirementDraft({
          actor: student.actor,
          documentId: acceptanceFile.slug,
          requirementSlug: "company-acceptance-form",
        })
      );
      await run(
        submitRequirement({
          actor: student.actor,
          requirementSlug: "company-acceptance-form",
        })
      );
      await run(
        reviewRequirementSubmission({
          actor: base.adviser,
          decision: "approve",
          placementSlug: placement.slug,
          requirementSlug: "company-acceptance-form",
        })
      );

      const releasedSummary = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const secondReconcile = await run(
        reconcilePlacementCreditRelease({
          actor: base.adviser,
          placementId: placement.slug,
        })
      );

      const releases = await db.orm.public.AuditLog.where({
        action: "placement.credit_release",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      expect({
        creditAfterClearance: {
          creditWithheldMinutes: releasedSummary.credit.creditWithheldMinutes,
          officialMinutes: releasedSummary.credit.officialMinutes,
        },
        creditWhilePending: {
          creditWithheldMinutes: withheldSummary.credit.creditWithheldMinutes,
          officialMinutes: withheldSummary.credit.officialMinutes,
        },
        deployedAtPresent: placementAfterWeekOne.deployedAt !== null,
        officialStartDate:
          placementAfterWeekOne.officialStartDate?.toISOString().slice(0, 10) ??
          null,
        printedTotalMismatch: {
          code: printedTotalMismatch.code,
          message: printedTotalMismatch.message,
        },
        placementStatus: placementAfterWeekOne.status,
        releases,
        secondReconcile: secondReconcile.released,
      }).toStrictEqual({
        creditAfterClearance: {
          creditWithheldMinutes: 0,
          officialMinutes: 420,
        },
        creditWhilePending: {
          creditWithheldMinutes: 420,
          officialMinutes: 0,
        },
        deployedAtPresent: true,
        officialStartDate: "2026-12-03",
        printedTotalMismatch: {
          code: "CONFLICT",
          message:
            "The printed total does not match the recorded structured minutes. Return the report for correction.",
        },
        placementStatus: "active",
        releases: 1,
        secondReconcile: false,
      });
    });
  });

  it("splits regular and overtime, credits authorized letters only and caps official credit at the ceiling", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const placement = await makePlacement(db, base, student, {
        confirmedAt: "2026-11-01",
        officialStartDate: "2026-11-01",
        slug: "placement-overtime",
      });

      await confirmCoverageFor(run, db, base, {
        agreementReference: "LCC-MOA-OVERTIME",
        coveredFrom: "2026-11-01",
        coveredUntil: null,
        fileSlug: "overtime-coverage-file",
        placementId: placement.slug,
        studentId: student.id,
      });

      const createApproved = async (
        placementId: bigint,
        studentId: bigint,
        workDate: string,
        minutes: number,
        suffix: string
      ) =>
        await db.orm.public.TimeRecord.create({
          breakMinutes: 0,
          placementId,
          renderedMinutes: minutes,
          slug: `time-${suffix}-${workDate}`,
          status: "approved",
          studentId,
          timeIn: new Date(`${workDate}T09:00:00.000Z`),
          timeOut: new Date(
            new Date(`${workDate}T09:00:00.000Z`).getTime() + minutes * 60_000
          ),
          workDate: new Date(workDate).toISOString().slice(0, 10),
        });

      await createApproved(placement.id, student.id, "2026-12-07", 600, "ot1");
      await createApproved(placement.id, student.id, "2026-12-08", 600, "ot2");
      await createApproved(placement.id, student.id, "2026-12-09", 500, "ot3");

      const unconfigured = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      expect(unconfigured.credit.officialMinutes).toBe(0);
      expect(unconfigured.credit.creditWithheldMinutes).toBeGreaterThan(0);

      const sharedInitialRequirement = await makeRequirement(db, base, {
        name: "Mandatory Initial Requirement",
        slug: "overtime-shared-requirement",
      });

      await db.orm.public.DocumentSubmission.create({
        placementId: placement.id,
        requirementId: sharedInitialRequirement.id,
        slug: "overtime-waived-submission",
        status: "waived",
        studentId: student.id,
      });

      const letterOne = await makeCleanFile(db, {
        fileName: "overtime-letter-one.pdf",
        slug: "overtime-letter-one",
        uploaderId: student.id,
      });

      const firstAuthorization = await run(
        submitOvertimeAuthorization({
          actor: student.actor,
          coveredFrom: "2026-12-07",
          coveredUntil: "2026-12-08",
          documentId: letterOne.slug,
          idempotencyKey: "overtime-letter-one-request",
          maxMinutes: 180,
          placementId: placement.slug,
        })
      );

      const repeatedSubmission = await run(
        submitOvertimeAuthorization({
          actor: student.actor,
          coveredFrom: "2026-12-07",
          coveredUntil: "2026-12-08",
          documentId: letterOne.slug,
          idempotencyKey: "overtime-letter-one-request",
          maxMinutes: 180,
          placementId: placement.slug,
        })
      );

      const overtimeRowsAfterRepeated =
        await db.orm.public.OvertimeAuthorization.where({
          placementId: placement.id,
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total);

      const overtimeAuditsAfterRepeated = await db.orm.public.AuditLog.where({
        action: "overtime.submit",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const beforeDecision = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const approvedDecision = await run(
        decideOvertimeAuthorization({
          actor: base.adviser,
          authorizationId: firstAuthorization.slug,
          decision: "approve",
          placementId: placement.slug,
        })
      );

      const afterApproval = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const repeatedDecision = await run(
        outcomeOf(
          decideOvertimeAuthorization({
            actor: base.adviser,
            authorizationId: firstAuthorization.slug,
            decision: "approve",
            placementId: placement.slug,
          })
        )
      );

      const letterTwo = await makeCleanFile(db, {
        fileName: "overtime-letter-two.pdf",
        slug: "overtime-letter-two",
        uploaderId: student.id,
      });

      const secondAuthorization = await run(
        submitOvertimeAuthorization({
          actor: student.actor,
          coveredFrom: "2026-12-09",
          coveredUntil: "2026-12-09",
          documentId: letterTwo.slug,
          maxMinutes: 20,
          placementId: placement.slug,
        })
      );

      await run(
        decideOvertimeAuthorization({
          actor: base.adviser,
          authorizationId: secondAuthorization.slug,
          decision: "deny",
          placementId: placement.slug,
          reason: "The letter does not cover the department.",
        })
      );

      const afterDenial = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const listedAuthorizations = await run(
        listOvertimeAuthorizations({
          actor: base.adviser,
          placementId: placement.slug,
        })
      );

      const deniedRow = listedAuthorizations.find(
        (row) => row.status === "denied"
      );

      const approvedRow = listedAuthorizations.find(
        (row) => row.status === "approved"
      );

      const cappedStudent = await makeStudent(db, base, {
        email: "student-cap@test.local",
        enrollmentSlug: "enrollment-cap",
        slug: "student-cap",
        studentCode: "20260091",
      });

      await db.orm.public.SystemSetting.upsert({
        create: {
          settingKey: "hours.daily_limit",
          settingValue: { minutes: 540 },
        },
        update: { settingValue: { minutes: 540 } },
        conflictOn: ["settingKey"],
      });

      const cappedPlacement = await makePlacement(db, base, cappedStudent, {
        confirmedAt: "2026-11-01",
        officialStartDate: "2026-11-01",
        slug: "placement-ceiling",
      });

      await confirmCoverageFor(run, db, base, {
        agreementReference: "LCC-MOA-CEILING",
        coveredFrom: "2026-11-01",
        coveredUntil: null,
        fileSlug: "ceiling-coverage-file",
        placementId: cappedPlacement.slug,
        studentId: cappedStudent.id,
      });
      await db.orm.public.DocumentSubmission.create({
        placementId: cappedPlacement.id,
        requirementId: sharedInitialRequirement.id,
        slug: "ceiling-waived-submission",
        status: "waived",
        studentId: cappedStudent.id,
      });

      const startDate = new Date("2026-11-01T00:00:00.000Z");
      await db.orm.public.TimeRecord.createAll(
        [...Array.from({ length: 64 }).keys()].map((index) => {
          const workDate = new Date(startDate.getTime() + index * 86_400_000)
            .toISOString()
            .slice(0, 10);

          return {
            breakMinutes: 0,
            placementId: cappedPlacement.id,
            renderedMinutes: 480,
            slug: `cap-time-${index}`,
            status: "approved",
            studentId: cappedStudent.id,
            timeIn: new Date(`${workDate}T00:00:00.000Z`),
            timeOut: new Date(`${workDate}T08:00:00.000Z`),
            workDate: new Date(workDate).toISOString().slice(0, 10),
          };
        })
      );

      const firstPage = await run(
        readAdviserWorkSummaries({ actor: base.adviser, limit: 1 })
      );

      const secondPage = await run(
        readAdviserWorkSummaries({ actor: base.adviser, offset: 1, limit: 1 })
      );

      expect({
        previousLimit: placement.dailyLimitMinutesSnapshot,
        currentLimit: cappedPlacement.dailyLimitMinutesSnapshot,
        firstPage: firstPage.map((row) => row.placement.slug),
        secondPage: secondPage.map((row) => row.placement.slug),
        regularMinutes: secondPage[0]?.credit.regularMinutes,
      }).toStrictEqual({
        previousLimit: 480,
        currentLimit: 540,
        firstPage: [cappedPlacement.slug],
        secondPage: [placement.slug],
        regularMinutes: afterDenial.credit.regularMinutes,
      });

      const cappedSummary = await run(
        readPlacementWorkSummary({
          actor: cappedStudent.actor,
          placementId: cappedPlacement.slug,
        })
      );

      expect({
        afterApproval: {
          actualMinutes: afterApproval.credit.actualMinutes,
          authorizedOvertimeMinutes:
            afterApproval.credit.authorizedOvertimeMinutes,
          officialMinutes: afterApproval.credit.officialMinutes,
          pendingOvertimeMinutes: afterApproval.credit.pendingOvertimeMinutes,
          regularMinutes: afterApproval.credit.regularMinutes,
        },
        afterDenial: {
          authorizedOvertimeMinutes:
            afterDenial.credit.authorizedOvertimeMinutes,
          deniedOvertimeMinutes: afterDenial.credit.deniedOvertimeMinutes,
          officialMinutes: afterDenial.credit.officialMinutes,
          pendingOvertimeMinutes: afterDenial.credit.pendingOvertimeMinutes,
        },
        approvedDecision: approvedDecision.status,
        beforeDecision: {
          authorizedOvertimeMinutes:
            beforeDecision.credit.authorizedOvertimeMinutes,
          pendingOvertimeMinutes: beforeDecision.credit.pendingOvertimeMinutes,
          regularMinutes: beforeDecision.credit.regularMinutes,
          verifiedMinutes: beforeDecision.credit.verifiedMinutes,
        },
        capped: {
          actualMinutes: cappedSummary.credit.actualMinutes,
          officialMinutes: cappedSummary.credit.officialMinutes,
          pefUnlocked: cappedSummary.credit.pefUnlocked,
          progressPercent: cappedSummary.credit.progressPercent,
          remainingMinutes: cappedSummary.credit.remainingMinutes,
        },
        authorizationStatuses: listedAuthorizations
          .map((row) => row.status)
          .toSorted(),
        approvedRow: {
          decidedByName: approvedRow?.decidedByName,
          documentFileName: approvedRow?.documentFileName,
          idIsRowId: approvedRow?.id !== approvedRow?.documentId,
        },
        deniedRow: {
          decidedByName: deniedRow?.decidedByName,
          decisionReason: deniedRow?.decisionReason,
          documentFileName: deniedRow?.documentFileName,
        },
        repeatedDecision: repeatedDecision.code,
        repeatedSubmissionSameSlug:
          repeatedSubmission.slug === firstAuthorization.slug,
        overtimeAuditsAfterRepeated,
        overtimeRowsAfterRepeated,
      }).toStrictEqual({
        afterApproval: {
          actualMinutes: 1700,
          authorizedOvertimeMinutes: 180,
          officialMinutes: 1620,
          pendingOvertimeMinutes: 80,
          regularMinutes: 1440,
        },
        afterDenial: {
          authorizedOvertimeMinutes: 180,
          deniedOvertimeMinutes: 20,
          officialMinutes: 1620,
          pendingOvertimeMinutes: 60,
        },
        approvedDecision: "approved",
        beforeDecision: {
          authorizedOvertimeMinutes: 0,
          pendingOvertimeMinutes: 260,
          regularMinutes: 1440,
          verifiedMinutes: 1440,
        },
        capped: {
          actualMinutes: 30_720,
          officialMinutes: 30_000,
          pefUnlocked: true,
          progressPercent: 100,
          remainingMinutes: 0,
        },
        authorizationStatuses: ["approved", "denied"],
        approvedRow: {
          decidedByName: "Ada Adviser",
          documentFileName: "overtime-letter-one.pdf",
          idIsRowId: true,
        },
        deniedRow: {
          decidedByName: "Ada Adviser",
          decisionReason: "The letter does not cover the department.",
          documentFileName: "overtime-letter-two.pdf",
        },
        repeatedDecision: "CONFLICT",
        repeatedSubmissionSameSlug: true,
        overtimeAuditsAfterRepeated: 1,
        overtimeRowsAfterRepeated: 1,
      });
    });
  });

  it("records restricted-date holds and reconciles student, adviser and internal representative summaries", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const placement = await makePlacement(db, base, student, {
        confirmedAt: "2026-11-01",
        officialStartDate: "2026-11-01",
        slug: "placement-summary",
      });

      await waiveInitialRequirement(
        db,
        base,
        placement,
        student,
        "summary-waived"
      );

      await confirmCoverageFor(run, db, base, {
        agreementReference: "LCC-MOA-SUMMARY",
        coveredFrom: "2026-11-01",
        coveredUntil: "2026-11-15",
        fileSlug: "summary-coverage-file",
        placementId: placement.slug,
        studentId: student.id,
      });
      await db.orm.public.TimeRecord.create({
        breakMinutes: 0,
        placementId: placement.id,
        renderedMinutes: 480,
        slug: "summary-time",
        status: "approved",
        studentId: student.id,
        timeIn: new Date("2026-11-02T00:00:00.000Z"),
        timeOut: new Date("2026-11-02T08:00:00.000Z"),
        workDate: "2026-11-02",
      });

      const hold = await run(
        createPlacementHold({
          actor: base.adviser,
          endsOn: "2026-12-10",
          idempotencyKey: "hold-summary-restriction",
          placementId: placement.slug,
          reason: "School restriction covers these dates.",
          source: "school",
          startsOn: "2026-12-09",
        })
      );

      const repeatedHold = await run(
        createPlacementHold({
          actor: base.adviser,
          endsOn: "2026-12-10",
          idempotencyKey: "hold-summary-restriction",
          placementId: placement.slug,
          reason: "School restriction covers these dates.",
          source: "school",
          startsOn: "2026-12-09",
        })
      );

      const blockedDuringHold = await run(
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
            workDate: "2026-12-09",
          })
        )
      );

      const heldSummary = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      await run(
        releasePlacementHold({
          actor: base.adviser,
          holdId: hold.slug,
          placementId: placement.slug,
          reason: "The school lifted the restriction.",
        })
      );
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
          workDate: "2026-12-09",
        })
      );

      const holds = await run(
        listPlacementHolds({
          actor: base.adviser,
          placementId: placement.slug,
        })
      );

      const holdNotices = await db.orm.public.Notification.where({
        recipientId: student.id,
        subjectSlug: placement.slug,
      })
        .orderBy([(x) => x.createdAt.asc(), (x) => x.id.asc()])
        .all();

      const representative = await db.orm.public.User.create({
        email: "representative-summary@test.local",
        givenName: "Rina",
        name: "Rina Representative",
        role: "company_representative",
        slug: "representative-summary",
        status: "active",
        surname: "Representative",
      });

      await db.orm.public.Company.where({ id: base.companyId }).updateFirst({
        employerUserId: representative.id,
      });

      const representativeActor: Actor = {
        assignmentId: representative.slug,
        role: "company_representative",
        scopeId: String(base.companyId),
        scopeType: "company",
        userId: String(representative.id),
      };

      const externalPlacement = await db.orm.public.Placement.create({
        adviserId: base.adviserId,
        companyId: base.companyId,
        confirmedAt: new Date("2026-11-01T00:00:00.000Z"),
        officialStartDate: "2026-11-01",
        positionTitle: "External Intern",
        programId: base.programId,
        requiredHoursSnapshot: 486,
        sectionId: base.sectionId,
        slug: "placement-external-summary",
        source: "external",
        status: "completed",
        studentId: student.id,
      });

      const studentSummary = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      const adviserSummary = await run(
        readAdviserWorkSummaries({ actor: base.adviser })
      );

      const representativeSummary = await run(
        readRepresentativeInternSummaries({
          actor: representativeActor,
        })
      );

      const detailedSummary = await run(
        outcomeOf(
          readPlacementWorkSummary({
            actor: representativeActor,
            placementId: placement.slug,
          })
        )
      );

      expect(detailedSummary.code).toBe("FORBIDDEN");
      expect(
        Object.keys(representativeSummary[0] ?? {}).toSorted()
      ).toStrictEqual([
        "adviserName",
        "branchName",
        "credit",
        "officialStartDate",
        "positionTitle",
        "programName",
        "semesterEndDate",
        "slug",
        "status",
        "studentName",
      ]);

      const representativeSummaryForExternal = await run(
        outcomeOf(
          readPlacementWorkSummary({
            actor: representativeActor,
            placementId: externalPlacement.slug,
          })
        )
      );

      const representativeCannotUpdate = await run(
        outcomeOf(
          createPlacementHold({
            actor: representativeActor,
            placementId: placement.slug,
            reason: "Representative cannot apply this restriction.",
            source: "company",
            startsOn: "2026-12-20",
          })
        )
      );

      await db.orm.public.AcademicTerm.where({ id: base.termId }).updateFirst({
        status: "closed",
      });

      const nextTerm = await db.orm.public.AcademicTerm.create({
        academicYear: "2026-2027",
        code: "2027-1",
        endDate: "2027-05-31",
        institutionId: BigInt(base.institutionSlugId),
        name: "2026-2027 Second Semester",
        semester: "second",
        slug: "2027-1",
        startDate: "2027-01-16",
        status: "upcoming",
      });

      await db.orm.public.Enrollment.create({
        programId: base.programId,
        sectionId: base.sectionId,
        slug: "enrollment-continuing-next",
        studentId: student.id,
        termId: nextTerm.id,
        yearLevel: 4,
      });

      const nextTermAdviser = await db.orm.public.User.create({
        email: "next-term-adviser@test.local",
        givenName: "Nico",
        institutionId: BigInt(base.institutionSlugId),
        name: "Nico Next",
        role: "adviser",
        slug: "next-term-adviser",
        status: "active",
        surname: "Next",
      });

      await db.orm.public.AdviserAssignment.create({
        adviserId: nextTermAdviser.id,
        assignedById: base.adviserId,
        programId: base.programId,
        sectionId: base.sectionId,
        slug: "assignment-next-term",
        termId: nextTerm.id,
      });

      const nextTermAdviserActor: Actor = {
        assignmentId: nextTermAdviser.slug,
        role: "adviser",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(nextTermAdviser.id),
      };

      const continuingSummary = await run(
        readPlacementWorkSummary({
          actor: base.adviser,
          placementId: placement.slug,
        })
      );

      const nextTermDenied = await run(
        outcomeOf(
          readPlacementWorkSummary({
            actor: nextTermAdviserActor,
            placementId: placement.slug,
          })
        )
      );

      const studentCredit = studentSummary.credit;

      const adviserCredit = adviserSummary.find(
        (row) => row.placement.slug === "placement-summary"
      )?.credit;

      const representativeCredit = representativeSummary[0]?.credit;

      expect({
        adviserMatchesStudent:
          JSON.stringify(adviserCredit) === JSON.stringify(studentCredit),
        blockedDuringHold: {
          code: blockedDuringHold.code,
          message: blockedDuringHold.message,
        },
        continuingAdviserSummary: continuingSummary.credit.officialMinutes,
        heldCreditPreserved: heldSummary.credit.officialMinutes,
        holdNoticeTitles: holdNotices.map((row) => row.title),
        holdReleaseBody: holdNotices.at(-1)?.body ?? null,
        holds: holds.map((row) => row.status),
        repeatedHoldSlug: repeatedHold.slug === hold.slug,
        nextTermDenied: nextTermDenied.code,
        representativeCannotUpdate: representativeCannotUpdate.code,
        representativeExternal: representativeSummaryForExternal.code,
        representativeMatchesStudent:
          representativeCredit?.officialMinutes ===
            studentCredit.officialMinutes &&
          representativeCredit.remainingMinutes ===
            studentCredit.remainingMinutes &&
          representativeCredit.targetMinutes === studentCredit.targetMinutes,
        representativeRows: representativeSummary.length,
        summaryOfficial: studentCredit.officialMinutes,
      }).toStrictEqual({
        adviserMatchesStudent: true,
        blockedDuringHold: {
          code: "CONFLICT",
          message:
            "A formal hold covers this date. Choose an authorized duty date.",
        },
        continuingAdviserSummary: 480,
        heldCreditPreserved: 480,
        holdNoticeTitles: [
          "Your MOA coverage is confirmed",
          "Your placement has a formal hold",
          "Your placement hold was released",
        ],
        holdReleaseBody:
          "The formal placement hold from 2026-12-09 to 2026-12-10 was released. Reason: The school lifted the restriction. Open Catalyst to review your placement record.",
        holds: ["released"],
        repeatedHoldSlug: true,
        nextTermDenied: "NOT_FOUND",
        representativeCannotUpdate: "FORBIDDEN",
        representativeExternal: "NOT_FOUND",
        representativeMatchesStudent: true,
        representativeRows: 1,
        summaryOfficial: 480,
      });
    });
  });

  it("reviews batches, returns only discrepant weeks and preserves signed versions", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const placement = await makePlacement(db, base, student, {
        confirmedAt: "2026-11-01",
        officialStartDate: "2026-11-01",
        slug: "placement-batch",
      });

      await confirmCoverageFor(run, db, base, {
        agreementReference: "LCC-MOA-BATCH",
        coveredFrom: "2026-11-01",
        coveredUntil: null,
        fileSlug: "batch-coverage-file",
        placementId: placement.slug,
        studentId: student.id,
      });
      await waiveInitialRequirement(db, base, placement, student, "batch");

      const makeWeek = async (input: {
        fileSlug: string;
        weekStart: string;
        workDates: readonly string[];
      }) => {
        const firstDate = input.workDates[0] ?? input.weekStart;

        await saveSimpleWorkDates(run, student.actor, {
          dates: input.workDates,
          endTime: "11:00",
        });

        const firstRecord = await db.orm.public.TimeRecord.where({
          placementId: placement.id,
          workDate: new Date(firstDate).toISOString().slice(0, 10),
        }).firstOrThrow();

        await run(
          submitTimeRecord({ actor: student.actor, slug: firstRecord.slug })
        );
        await run(
          saveStudentWarDraft({
            actor: student.actor,
            days: [
              ...input.workDates.map((workDate) => ({
                accomplishments: "Completed the daily work report.",
                workDate,
              })),
              {
                accomplishments: "",
                status: "day_off",
                workDate: input.weekStart,
              },
            ],
            weekStart: input.weekStart,
          })
        );

        const week = await run(
          readStudentWarWeek({
            actor: student.actor,
            copyJournalSlug: null,
            week: input.weekStart,
          })
        );

        if (week.kind !== "ready") {
          throw new TypeError("Expected the weekly report to be ready.");
        }

        const signed = signFileFor(
          input.fileSlug,
          new Uint8Array(Buffer.from(`%PDF-1.4\n${input.fileSlug}\n%%EOF\n`))
        );

        return await run(
          submitStudentWarReport({
            actor: student.actor,
            acknowledgment: true,
            contentHash: week.contentHash,
            file: {
              checksumSha256: signed.checksumSha256,
              fileName: signed.fileName,
              mimeType: signed.mimeType,
              sizeBytes: signed.sizeBytes,
              storageKey: signed.storageKey,
            },
            weekStart: input.weekStart,
          })
        );
      };

      await makeWeek({
        fileSlug: "batch-week-one",
        weekStart: "2026-11-01",
        workDates: [
          "2026-11-02",
          "2026-11-03",
          "2026-11-04",
          "2026-11-05",
          "2026-11-06",
        ],
      });
      await makeWeek({
        fileSlug: "batch-week-two",
        weekStart: "2026-11-08",
        workDates: [
          "2026-11-09",
          "2026-11-10",
          "2026-11-11",
          "2026-11-12",
          "2026-11-13",
        ],
      });

      const reports = await db.orm.public.WeeklyReport.where({
        placementId: placement.id,
      })
        .orderBy((x) => x.weekStartDate.asc())
        .all();

      const [firstReport, secondReport] = reports;

      if (firstReport === undefined || secondReport === undefined) {
        throw new TypeError("Expected two weekly reports.");
      }

      const returnedBatch = await run(
        decideWarBatch({
          actor: base.adviser,
          decision: "return",
          reason: "Correct the Tuesday accomplishment details.",
          submissionIds: [firstReport.slug],
        })
      );

      const statusAfterReturn = await db.orm.public.WeeklyReport.where({
        placementId: placement.id,
      })
        .select("slug", "status")
        .orderBy((x) => x.weekStartDate.asc())
        .all();

      const firstAfterReturn = await db.orm.public.WeeklyReport.where({
        id: firstReport.id,
      }).firstOrThrow();

      const firstWeekBeforeResubmit = await run(
        readStudentWarWeek({
          actor: student.actor,
          copyJournalSlug: null,
          week: "2026-11-01",
        })
      );

      if (firstWeekBeforeResubmit.kind !== "ready") {
        throw new TypeError("Expected the returned week to be editable.");
      }

      const replacement = signFileFor(
        "batch-week-one-corrected",
        new Uint8Array(
          Buffer.from("%PDF-1.4\nbatch-week-one-corrected\n%%EOF\n")
        )
      );

      await run(
        saveStudentWarDraft({
          actor: student.actor,
          days: [
            ...[
              "2026-11-02",
              "2026-11-03",
              "2026-11-04",
              "2026-11-05",
              "2026-11-06",
            ].map((workDate) => ({
              accomplishments: "Corrected the daily work report.",
              workDate,
            })),
            { accomplishments: "", status: "day_off", workDate: "2026-11-01" },
          ],
          weekStart: "2026-11-01",
        })
      );

      const correctedWeek = await run(
        readStudentWarWeek({
          actor: student.actor,
          copyJournalSlug: null,
          week: "2026-11-01",
        })
      );

      if (correctedWeek.kind !== "ready") {
        throw new TypeError("Expected the corrected week to be ready.");
      }

      await run(
        submitStudentWarReport({
          actor: student.actor,
          acknowledgment: true,
          contentHash: correctedWeek.contentHash,
          file: {
            checksumSha256: replacement.checksumSha256,
            fileName: replacement.fileName,
            mimeType: replacement.mimeType,
            sizeBytes: replacement.sizeBytes,
            storageKey: replacement.storageKey,
          },
          weekStart: "2026-11-01",
        })
      );

      const recordedBatch = await run(
        decideWarBatch({
          actor: base.adviser,
          decision: "record",
          submissionIds: [firstReport.slug, secondReport.slug],
        })
      );

      const firstVersions = await db.orm.public.WeeklyReportVersion.where({
        reportId: firstReport.id,
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const summary = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      expect({
        correctedVersions: firstVersions,
        recordedBatch: recordedBatch.map((row) => row.status),
        returnReason: firstAfterReturn.reviewFeedback,
        returnedBatch: returnedBatch.map((row) => row.status),
        statusAfterReturn: statusAfterReturn.map((row) => row.status),
        summaryOfficialMinutes: summary.credit.officialMinutes,
      }).toStrictEqual({
        correctedVersions: 2,
        recordedBatch: ["recorded", "recorded"],
        returnReason: "Correct the Tuesday accomplishment details.",
        returnedBatch: ["returned"],
        statusAfterReturn: ["needs_revision", "submitted"],
        summaryOfficialMinutes: 1200,
      });
    });
  });

  it("deploys from the first approved report in a later week and reopens submitted reports", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const placement = await makePlacement(db, base, student, {
        confirmedAt: "2026-11-01",
        officialStartDate: null,
        slug: "placement-later-first-week",
        status: "pending_deployment",
      });

      await confirmCoverageFor(run, db, base, {
        agreementReference: "LCC-MOA-LATER-WEEK",
        coveredFrom: "2026-11-01",
        coveredUntil: null,
        fileSlug: "later-week-coverage-file",
        placementId: placement.slug,
        studentId: student.id,
      });
      await waiveInitialRequirement(db, base, placement, student, "later-week");

      const laterWeek = await submitTestWeek(run, db, {
        actor: student.actor,
        fileSlug: "later-week-report",
        placementId: placement.id,
        weekStart: "2026-11-29",
        workDates: [
          "2026-11-30",
          "2026-12-01",
          "2026-12-02",
          "2026-12-03",
          "2026-12-04",
        ],
      });

      await run(
        decideWar({
          actor: base.adviser,
          decision: "record",
          submissionId: laterWeek.report.slug,
        })
      );

      const placementAfterDeploy = await db.orm.public.Placement.where({
        id: placement.id,
      }).firstOrThrow();

      const secondWeek = await submitTestWeek(run, db, {
        actor: student.actor,
        fileSlug: "submitted-reopen-report",
        placementId: placement.id,
        weekStart: "2026-12-06",
        workDates: [
          "2026-12-07",
          "2026-12-08",
          "2026-12-09",
          "2026-12-10",
          "2026-12-11",
        ],
      });

      const reopened = await run(
        reopenWar({
          actor: base.adviser,
          reason: "Correct the submitted Monday entry.",
          submissionId: secondWeek.report.slug,
        })
      );

      const reportAfterReopen = await db.orm.public.WeeklyReport.where({
        id: secondWeek.report.id,
      }).firstOrThrow();

      const editableWeek = await run(
        readStudentWarWeek({
          actor: student.actor,
          copyJournalSlug: null,
          week: "2026-12-06",
        })
      );

      expect({
        deployedAtPresent: placementAfterDeploy.deployedAt !== null,
        officialStartDate:
          placementAfterDeploy.officialStartDate?.toISOString().slice(0, 10) ??
          null,
        placementStatus: placementAfterDeploy.status,
        reopenedStatus: reopened.status,
        reportStatusAfterReopen: reportAfterReopen.status,
        reportFeedback: reportAfterReopen.reviewFeedback,
        studentCanEdit: editableWeek.kind === "ready" && editableWeek.editable,
      }).toStrictEqual({
        deployedAtPresent: true,
        officialStartDate: "2026-11-30",
        placementStatus: "active",
        reopenedStatus: "returned",
        reportStatusAfterReopen: "needs_revision",
        reportFeedback: "Correct the submitted Monday entry.",
        studentCanEdit: true,
      });
    });
  });

  it("keeps batch review atomic and returns only the discrepant report", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const placement = await makePlacement(db, base, student, {
        confirmedAt: "2026-11-01",
        officialStartDate: "2026-11-01",
        slug: "placement-batch-atomic",
      });

      await confirmCoverageFor(run, db, base, {
        agreementReference: "LCC-MOA-BATCH-ATOMIC",
        coveredFrom: "2026-11-01",
        coveredUntil: null,
        fileSlug: "batch-atomic-coverage-file",
        placementId: placement.slug,
        studentId: student.id,
      });
      await waiveInitialRequirement(
        db,
        base,
        placement,
        student,
        "batch-atomic"
      );

      const firstWeek = await submitTestWeek(run, db, {
        actor: student.actor,
        fileSlug: "batch-atomic-one",
        placementId: placement.id,
        weekStart: "2026-11-29",
        workDates: [
          "2026-11-30",
          "2026-12-01",
          "2026-12-02",
          "2026-12-03",
          "2026-12-04",
        ],
      });

      const secondWeek = await submitTestWeek(run, db, {
        actor: student.actor,
        fileSlug: "batch-atomic-two",
        placementId: placement.id,
        weekStart: "2026-12-06",
        workDates: [
          "2026-12-07",
          "2026-12-08",
          "2026-12-09",
          "2026-12-10",
          "2026-12-11",
        ],
      });

      const failedAtomic = await run(
        outcomeOf(
          decideWarBatch({
            actor: base.adviser,
            decision: "record",
            recordedMinutes: {
              [firstWeek.report.slug]: 600,
            },
            submissionIds: [firstWeek.report.slug, "missing-week-report"],
          })
        )
      );

      const statusesAfterFailure = await db.orm.public.WeeklyReport.where({
        placementId: placement.id,
      })
        .select("status")
        .orderBy((x) => x.weekStartDate.asc())
        .all();

      const discrepancyBatch = await run(
        decideWarBatch({
          actor: base.adviser,
          decision: "record",
          recordedMinutes: {
            [firstWeek.report.slug]: 600,
            [secondWeek.report.slug]: 999,
          },
          submissionIds: [firstWeek.report.slug, secondWeek.report.slug],
        })
      );

      const statusesAfterDiscrepancy = await db.orm.public.WeeklyReport.where({
        placementId: placement.id,
      })
        .select("reviewFeedback", "status")
        .orderBy((x) => x.weekStartDate.asc())
        .all();

      const returnedSecond = await run(
        readStudentWarWeek({
          actor: student.actor,
          copyJournalSlug: null,
          week: "2026-12-06",
        })
      );

      if (returnedSecond.kind !== "ready") {
        throw new TypeError("Expected the discrepant week to be editable.");
      }

      await run(
        saveStudentWarDraft({
          actor: student.actor,
          days: [
            ...[
              "2026-12-07",
              "2026-12-08",
              "2026-12-09",
              "2026-12-10",
              "2026-12-11",
            ].map((workDate) => ({
              accomplishments: "Corrected the weekly work summary.",
              workDate,
            })),
            {
              accomplishments: "",
              status: "day_off",
              workDate: "2026-12-06",
            },
          ],
          weekStart: "2026-12-06",
        })
      );

      const correctedSecond = readyWeek(
        await run(
          readStudentWarWeek({
            actor: student.actor,
            copyJournalSlug: null,
            week: "2026-12-06",
          })
        )
      );

      const correctedSigned = signFileFor(
        "batch-atomic-two-corrected",
        new Uint8Array(Buffer.from("%PDF-1.4\ncorrected\n%%EOF\n"))
      );

      await run(
        submitStudentWarReport({
          actor: student.actor,
          acknowledgment: true,
          contentHash: correctedSecond.contentHash,
          file: {
            checksumSha256: correctedSigned.checksumSha256,
            fileName: correctedSigned.fileName,
            mimeType: correctedSigned.mimeType,
            sizeBytes: correctedSigned.sizeBytes,
            storageKey: correctedSigned.storageKey,
          },
          weekStart: "2026-12-06",
        })
      );

      const correctedBatch = await run(
        decideWarBatch({
          actor: base.adviser,
          decision: "record",
          recordedMinutes: {
            [secondWeek.report.slug]: 600,
          },
          submissionIds: [secondWeek.report.slug],
        })
      );

      const summary = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

      expect({
        discrepancyBatch: discrepancyBatch.map((row) => row.status),
        failedAtomic: failedAtomic.code,
        statusesAfterDiscrepancy: statusesAfterDiscrepancy.map((row) => ({
          feedback: row.reviewFeedback,
          status: row.status,
        })),
        statusesAfterFailure: statusesAfterFailure.map((row) => row.status),
        correctedBatch: correctedBatch.map((row) => row.status),
        summaryOfficialMinutes: summary.credit.officialMinutes,
      }).toStrictEqual({
        discrepancyBatch: ["recorded", "returned"],
        failedAtomic: "NOT_FOUND",
        statusesAfterDiscrepancy: [
          { feedback: null, status: "approved" },
          {
            feedback:
              "The printed total does not match the recorded structured minutes.",
            status: "needs_revision",
          },
        ],
        statusesAfterFailure: ["submitted", "submitted"],
        correctedBatch: ["recorded"],
        summaryOfficialMinutes: 1200,
      });
    });
  });

  it("returns only authorized MOA status fields to Auditors and denies shared MOA directory access", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);
      const student = await makeStudent(db, base);

      const placement = await makePlacement(db, base, student, {
        slug: "auditor-moa-status",
      });

      const placementId = placement.slug;

      const moaFile = await makeCleanFile(db, {
        fileName: "private-moa.pdf",
        slug: "private-moa-file",
        uploaderId: base.adviserId,
      });

      const proposalFile = await makeCleanFile(db, {
        fileName: "private-proposal.pdf",
        slug: "private-proposal-file",
        uploaderId: student.id,
      });

      await run(
        confirmMoaCoverage({
          actor: base.adviser,
          agreementReference: "LCC-MOA-PRIVATE-REF",
          coveredFrom: "2026-11-01",
          coveredUntil: "2026-12-31",
          documentId: moaFile.slug,
          notes: "Private coverage coordination note.",
          notarized: true,
          placementId,
        })
      );

      const proposal = await run(
        submitMoaProposal({
          actor: student.actor,
          agreementReference: "LCC-MOA-PROPOSAL-PRIVATE",
          documentId: proposalFile.slug,
          kind: "company_terms",
          placementId,
          terms: "Private proposed contractual terms.",
        })
      );

      await run(
        reviewMoaProposal({
          actor: base.adviser,
          decision: "reject",
          placementId,
          proposalId: proposal.slug,
          reason: "Private reviewer rejection reason.",
        })
      );

      const auditorUser = await db.user.create({
        data: {
          email: "auditor-status@test.local",
          givenName: "Ava",
          institutionId: base.institutionId,
          name: "Ava Auditor",
          role: "auditor",
          slug: "auditor-moa-status",
          status: "active",
          surname: "Auditor",
        },
      });

      const auditor: Actor = {
        assignmentId: auditorUser.slug,
        role: "auditor",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(auditorUser.id),
      };

      const representativeUser = await db.user.create({
        data: {
          email: "representative-status@test.local",
          givenName: "Rina",
          institutionId: base.institutionId,
          name: "Rina Representative",
          role: "company_representative",
          slug: "representative-moa-status",
          status: "active",
          surname: "Representative",
        },
      });

      const representative: Actor = {
        assignmentId: representativeUser.slug,
        role: "company_representative",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(representativeUser.id),
      };

      const auditorCoverages = await run(
        listMoaCoverages({ actor: auditor, placementId })
      );

      const auditorProposals = await run(
        listMoaProposals({ actor: auditor, placementId })
      );

      const [auditorCoverage] = auditorCoverages;
      const [auditorProposal] = auditorProposals;

      const adviserCoverages = await run(
        listMoaCoverages({ actor: base.adviser, placementId })
      );

      const studentCoverages = await run(
        listMoaCoverages({ actor: student.actor, placementId })
      );

      const studentProposals = await run(
        listMoaProposals({ actor: student.actor, placementId })
      );

      const sharedCoverages = await run(
        listSharedMoaCoverages({ actor: base.adviser })
      );

      const auditorShared = await run(
        outcomeOf(listSharedMoaCoverages({ actor: auditor }))
      );

      const representativeDenials = {
        coverages: await run(
          outcomeOf(listMoaCoverages({ actor: representative, placementId }))
        ),
        proposals: await run(
          outcomeOf(listMoaProposals({ actor: representative, placementId }))
        ),
        shared: await run(
          outcomeOf(listSharedMoaCoverages({ actor: representative }))
        ),
      };

      const coverageJson = JSON.stringify(auditorCoverages);
      const proposalJson = JSON.stringify(auditorProposals);
      const adviserCoverageJson = JSON.stringify(adviserCoverages);
      const studentCoverageJson = JSON.stringify(studentCoverages);
      const studentProposalJson = JSON.stringify(studentProposals);

      expect({
        auditor: {
          coverageKeys: Object.keys(auditorCoverage ?? {}).toSorted(),
          coverageLeaks: {
            document: coverageJson.includes(moaFile.slug),
            notes: coverageJson.includes("Private coverage coordination note."),
            reviewer: coverageJson.includes("Ada Adviser"),
            student: "studentId" in (auditorCoverage ?? {}),
          },
          coverageStatus: {
            agreementReference: auditorCoverage?.agreementReference,
            coveredFrom: auditorCoverage?.coveredFrom,
            coveredUntil: auditorCoverage?.coveredUntil,
            isActive: auditorCoverage?.isActive,
            notarized: auditorCoverage?.notarized,
          },
          proposalKeys: Object.keys(auditorProposal ?? {}).toSorted(),
          proposalLeaks: {
            document: proposalJson.includes(proposalFile.slug),
            reason: proposalJson.includes("Private reviewer rejection reason."),
            reviewer: proposalJson.includes("Ada Adviser"),
            student: "studentId" in (auditorProposal ?? {}),
            terms: proposalJson.includes("Private proposed contractual terms."),
          },
          proposalStatus: {
            agreementReference: auditorProposal?.agreementReference,
            kind: auditorProposal?.kind,
            status: auditorProposal?.status,
          },
          shared: auditorShared.code,
        },
        adviser: {
          coverageHasDocument: adviserCoverageJson.includes(moaFile.slug),
          coverageHasNotes: adviserCoverageJson.includes(
            "Private coverage coordination note."
          ),
          coverageHasReviewer: adviserCoverageJson.includes("Ada Adviser"),
          sharedHasDocument: JSON.stringify(sharedCoverages).includes(
            moaFile.slug
          ),
          sharedHasNotes: JSON.stringify(sharedCoverages).includes(
            "Private coverage coordination note."
          ),
        },
        student: {
          coverageHasDocument: studentCoverageJson.includes(moaFile.slug),
          coverageHasNotes: studentCoverageJson.includes(
            "Private coverage coordination note."
          ),
          proposalHasDocument: studentProposalJson.includes(proposalFile.slug),
          proposalHasReason: studentProposalJson.includes(
            "Private reviewer rejection reason."
          ),
          proposalHasTerms: studentProposalJson.includes(
            "Private proposed contractual terms."
          ),
        },
        representative: {
          coverages: representativeDenials.coverages.code,
          proposals: representativeDenials.proposals.code,
          shared: representativeDenials.shared.code,
        },
      }).toStrictEqual({
        adviser: {
          coverageHasDocument: true,
          coverageHasNotes: true,
          coverageHasReviewer: true,
          sharedHasDocument: true,
          sharedHasNotes: true,
        },
        auditor: {
          coverageKeys: [
            "agreementReference",
            "coveredFrom",
            "coveredProgramId",
            "coveredUntil",
            "coveredWorkplace",
            "isActive",
            "notarized",
            "slug",
          ],
          coverageLeaks: {
            document: false,
            notes: false,
            reviewer: false,
            student: false,
          },
          coverageStatus: {
            agreementReference: "LCC-MOA-PRIVATE-REF",
            coveredFrom: "2026-11-01",
            coveredUntil: "2026-12-31",
            isActive: true,
            notarized: true,
          },
          proposalKeys: [
            "agreementReference",
            "createdAt",
            "id",
            "kind",
            "reviewedAt",
            "slug",
            "status",
          ],
          proposalLeaks: {
            document: false,
            reason: false,
            reviewer: false,
            student: false,
            terms: false,
          },
          proposalStatus: {
            agreementReference: "LCC-MOA-PROPOSAL-PRIVATE",
            kind: "company_terms",
            status: "rejected",
          },
          shared: "FORBIDDEN",
        },
        representative: {
          coverages: "FORBIDDEN",
          proposals: "FORBIDDEN",
          shared: "FORBIDDEN",
        },
        student: {
          coverageHasDocument: true,
          coverageHasNotes: true,
          proposalHasDocument: true,
          proposalHasReason: true,
          proposalHasTerms: true,
        },
      });
    });
  });
});
