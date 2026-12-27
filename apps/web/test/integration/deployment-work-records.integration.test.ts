import { createHash } from "node:crypto";

import type { Actor } from "@catalyst-v2/core/identity";
import type {
  StudentWarWeekReady,
  StudentWarWeekView,
} from "@catalyst-v2/core/ojt-records";
import {
  confirmMoaCoverage,
  createPlacementHold,
  decideOvertimeAuthorization,
  decideWar,
  decideWarBatch,
  listMoaCoverages,
  listOvertimeAuthorizations,
  listPlacementHolds,
  listSharedMoaCoverages,
  readRepresentativeInternSummaries,
  readAdviserWorkSummaries,
  readPlacementWorkSummary,
  readStudentLedger,
  readStudentWarWeek,
  reconcilePlacementCreditRelease,
  saveJournalNote,
  releasePlacementHold,
  reopenWar,
  saveStudentWarDraft,
  saveTimeRecord,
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
      abbreviation: "BSIS",
      institutionId: institution,
      name: "BS Information Systems",
      ojtStartYear: 4,
      requiredHoursDefault: 486,
      slug: "bsis",
      totalYearLevels: 4,
    },
  });

  const section = await db.section.create({
    data: {
      generatedName: "BSIS 4-A",
      programId: program.id,
      sectionIdentifier: "A",
      slug: "bsis-4a",
      termId: term.id,
      yearLevel: 4,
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
  const user = await db.user.create({
    data: {
      email: options.email ?? "student-records@test.local",
      givenName: "Mika",
      institutionId: base.institutionId,
      name: "Mika Records",
      role: "student",
      slug: options.slug ?? "student-records",
      status: "active",
      surname: "Records",
    },
  });

  await db.studentProfile.create({
    data: { studentId: options.studentCode ?? "20260089", userId: user.id },
  });

  const enrollment = await db.enrollment.create({
    data: {
      programId: base.programId,
      sectionId: base.sectionId,
      slug: options.enrollmentSlug ?? "enrollment-records",
      studentId: user.id,
      termId: base.termId,
      yearLevel: 4,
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
  await db.placement.create({
    data: {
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
    },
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
  await db.file.create({
    data: {
      mimeType: "application/pdf",
      originalFilename: input.fileName,
      scanStatus: "clean",
      sizeBytes: 2048n,
      slug: input.slug,
      storageKey: input.storageKey ?? `test/${input.slug}.pdf`,
      uploadedById: input.uploaderId,
    },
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
  await db.requirement.create({
    data: {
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
    },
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

describe("Phase 6 deployment and work records", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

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
        uploaderId: student.id,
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

      const otherAdviser = await db.user.create({
        data: {
          email: "other-moa-adviser@test.local",
          givenName: "Owen",
          institutionId: BigInt(base.institutionSlugId),
          name: "Owen Adviser",
          role: "adviser",
          slug: "other-moa-adviser",
          status: "active",
          surname: "Adviser",
        },
      });

      const otherAdviserActor: Actor = {
        assignmentId: otherAdviser.slug,
        role: "adviser",
        scopeId: base.institutionSlugId,
        scopeType: "institution",
        userId: String(otherAdviser.id),
      };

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

      const auditor = await db.user.create({
        data: {
          email: "auditor-moa@test.local",
          givenName: "Ava",
          institutionId: BigInt(base.institutionSlugId),
          name: "Ava Auditor",
          role: "auditor",
          slug: "auditor-moa",
          status: "active",
          surname: "Auditor",
        },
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

      const coverageAudits = await db.auditLog.count({
        where: { action: "moa.coverage_confirm" },
      });

      const coverageNotices = await db.notification.count({
        where: { notificationType: "deployment" },
      });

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
        published: "Endorsement letter",
        secondCoverage: "LCC-MOA-2026-001",
        templates: ["endorsement_letter"],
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

      await run(
        confirmMoaCoverage({
          actor: base.adviser,
          agreementReference: "LCC-MOA-2026-001",
          coveredFrom: "2026-12-20",
          coveredUntil: null,
          notarized: true,
          placementId: placement.slug,
        })
      );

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

      await db.timeRecord.update({
        data: { renderedMinutes: 480, status: "approved" },
        where: { slug: savedTime.records[0]?.slug ?? "" },
      });

      const withheld = await run(
        readPlacementWorkSummary({
          actor: student.actor,
          placementId: placement.slug,
        })
      );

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

      await approveDigital("company-acceptance-form");
      await approveDigital("moa");
      await approveDigital("scr");

      const scrPhysicalAllowed = await run(
        recordRequirementPhysicalReceipt({
          actor: base.adviser,
          note: "Seen in the folder.",
          placementSlug: placement.slug,
          requirementSlug: "valid-ids",
        })
      );

      const moaAfterDigital = await db.documentSubmission.findFirstOrThrow({
        where: {
          placementId: placement.id,
          requirement: { slug: "moa" },
        },
      });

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

      const comApproval = await approveDigital("com");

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

      const releaseAudits = await db.auditLog.count({
        where: { action: "placement.credit_release" },
      });

      const releaseNotices = await db.notification.count({
        where: { notificationType: "completion" },
      });

      const placementAfter = await db.placement.findUniqueOrThrow({
        where: { id: placement.id },
      });

      expect({
        beforeLastItem: {
          creditWithheldMinutes: beforeLastItem.credit.creditWithheldMinutes,
          officialMinutes: beforeLastItem.credit.officialMinutes,
        },
        comApproval: comApproval.status,
        digitalPhysicalRejected: digitalPhysicalRejected.code,
        moaAfterDigital: moaAfterDigital.status,
        moaReceipt: moaReceipt.status,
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
        comApproval: "approved",
        digitalPhysicalRejected: "CONFLICT",
        moaAfterDigital: "under_review",
        moaReceipt: "approved",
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

      const firstMonday = await db.timeRecord.findFirstOrThrow({
        where: { placementId: placement.id, workDate: new Date("2026-12-07") },
      });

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

      const firstReport = await db.weeklyReport.findFirstOrThrow({
        where: {
          placementId: placement.id,
          weekStartDate: new Date("2026-12-06"),
        },
      });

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

      const versionRows = await db.weeklyReportVersion.findMany({
        orderBy: { revision: "asc" },
        where: { reportId: firstReport.id },
      });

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

      const firstSevenDay = await db.timeRecord.findFirstOrThrow({
        where: { placementId: placement.id, workDate: new Date("2026-11-29") },
      });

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

      const sevenDayReport = await db.weeklyReport.findFirstOrThrow({
        where: {
          placementId: placement.id,
          weekStartDate: new Date("2026-11-29"),
        },
      });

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

      expect({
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
          hasJournalSecret: ledger.text.includes(
            "Private journal text that must never appear in a report."
          ),
          hasStudent: ledger.text.includes("Mika Records"),
        },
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
        firstDecision: "recorded",
        firstSubmitted: "submitted",
        finalWeek: {
          historySubmits: 2,
          restProblem: null,
          status: "approved",
        },
        ledger: {
          creditEffectMinutes: 0,
          hasJournalSecret: false,
          hasStudent: true,
        },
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

      await run(
        confirmMoaCoverage({
          actor: base.adviser,
          agreementReference: "LCC-MOA-WEEK1",
          coveredFrom: "2026-12-01",
          coveredUntil: null,
          notarized: true,
          placementId: placement.slug,
        })
      );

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

      const weekReport = await db.weeklyReport.findFirstOrThrow({
        where: {
          placementId: placement.id,
          weekStartDate: new Date("2026-11-29"),
        },
      });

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

      const placementAfterWeekOne = await db.placement.findUniqueOrThrow({
        where: { id: placement.id },
      });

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

      const releases = await db.auditLog.count({
        where: { action: "placement.credit_release" },
      });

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

      const createApproved = async (
        placementId: bigint,
        studentId: bigint,
        workDate: string,
        minutes: number,
        suffix: string
      ) =>
        await db.timeRecord.create({
          data: {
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
            workDate: new Date(workDate),
          },
        });

      await createApproved(placement.id, student.id, "2026-12-07", 600, "ot1");
      await createApproved(placement.id, student.id, "2026-12-08", 600, "ot2");
      await createApproved(placement.id, student.id, "2026-12-09", 500, "ot3");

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
          maxMinutes: 180,
          placementId: placement.slug,
        })
      );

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

      const cappedStudent = await makeStudent(db, base, {
        email: "student-cap@test.local",
        enrollmentSlug: "enrollment-cap",
        slug: "student-cap",
        studentCode: "20260091",
      });

      const cappedPlacement = await makePlacement(db, base, cappedStudent, {
        confirmedAt: "2026-11-01",
        officialStartDate: "2026-11-01",
        slug: "placement-ceiling",
      });

      const startDate = new Date("2026-11-01T00:00:00.000Z");
      await db.timeRecord.createMany({
        data: [...Array.from({ length: 64 }).keys()].map((index) => {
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
            workDate: new Date(workDate),
          };
        }),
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
        repeatedDecision: repeatedDecision.code,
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
        repeatedDecision: "CONFLICT",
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

      await run(
        confirmMoaCoverage({
          actor: base.adviser,
          agreementReference: "LCC-MOA-SUMMARY",
          coveredFrom: "2026-11-01",
          coveredUntil: "2026-11-15",
          notarized: true,
          placementId: placement.slug,
        })
      );
      await db.timeRecord.create({
        data: {
          breakMinutes: 0,
          placementId: placement.id,
          renderedMinutes: 480,
          slug: "summary-time",
          status: "approved",
          studentId: student.id,
          timeIn: new Date("2026-11-02T00:00:00.000Z"),
          timeOut: new Date("2026-11-02T08:00:00.000Z"),
          workDate: new Date("2026-11-02"),
        },
      });

      const hold = await run(
        createPlacementHold({
          actor: base.adviser,
          endsOn: "2026-12-10",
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

      const representative = await db.user.create({
        data: {
          email: "representative-summary@test.local",
          givenName: "Rina",
          name: "Rina Representative",
          role: "company_representative",
          slug: "representative-summary",
          status: "active",
          surname: "Representative",
        },
      });

      await db.company.update({
        data: { employerUserId: representative.id },
        where: { id: base.companyId },
      });

      const representativeActor: Actor = {
        assignmentId: representative.slug,
        role: "company_representative",
        scopeId: String(base.companyId),
        scopeType: "company",
        userId: String(representative.id),
      };

      const externalPlacement = await db.placement.create({
        data: {
          adviserId: base.adviserId,
          companyId: base.companyId,
          confirmedAt: new Date("2026-11-01T00:00:00.000Z"),
          officialStartDate: new Date("2026-11-01T00:00:00.000Z"),
          positionTitle: "External Intern",
          programId: base.programId,
          requiredHoursSnapshot: 486,
          sectionId: base.sectionId,
          slug: "placement-external-summary",
          source: "external",
          status: "completed",
          studentId: student.id,
        },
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

      await db.academicTerm.update({
        data: { status: "closed" },
        where: { id: base.termId },
      });

      const nextTerm = await db.academicTerm.create({
        data: {
          academicYear: "2026-2027",
          code: "2027-1",
          endDate: new Date("2027-05-31"),
          institutionId: BigInt(base.institutionSlugId),
          name: "2026-2027 Second Semester",
          semester: "second",
          slug: "2027-1",
          startDate: new Date("2027-01-16"),
          status: "upcoming",
        },
      });

      await db.enrollment.create({
        data: {
          programId: base.programId,
          sectionId: base.sectionId,
          slug: "enrollment-continuing-next",
          studentId: student.id,
          termId: nextTerm.id,
          yearLevel: 4,
        },
      });

      const nextTermAdviser = await db.user.create({
        data: {
          email: "next-term-adviser@test.local",
          givenName: "Nico",
          institutionId: BigInt(base.institutionSlugId),
          name: "Nico Next",
          role: "adviser",
          slug: "next-term-adviser",
          status: "active",
          surname: "Next",
        },
      });

      await db.adviserAssignment.create({
        data: {
          adviserId: nextTermAdviser.id,
          assignedById: base.adviserId,
          programId: base.programId,
          sectionId: base.sectionId,
          slug: "assignment-next-term",
          termId: nextTerm.id,
        },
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
        holds: holds.map((row) => row.status),
        nextTermDenied: nextTermDenied.code,
        representativeCannotUpdate: representativeCannotUpdate.code,
        representativeExternal: representativeSummaryForExternal.code,
        representativeMatchesStudent:
          JSON.stringify(representativeCredit) ===
          JSON.stringify(studentCredit),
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
        holds: ["released"],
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

        const firstRecord = await db.timeRecord.findFirstOrThrow({
          where: {
            placementId: placement.id,
            workDate: new Date(firstDate),
          },
        });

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

      const reports = await db.weeklyReport.findMany({
        orderBy: { weekStartDate: "asc" },
        where: { placementId: placement.id },
      });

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

      const statusAfterReturn = await db.weeklyReport.findMany({
        orderBy: { weekStartDate: "asc" },
        select: { slug: true, status: true },
        where: { placementId: placement.id },
      });

      const firstAfterReturn = await db.weeklyReport.findUniqueOrThrow({
        where: { id: firstReport.id },
      });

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

      const firstVersions = await db.weeklyReportVersion.count({
        where: { reportId: firstReport.id },
      });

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
});
