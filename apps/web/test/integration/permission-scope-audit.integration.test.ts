import type { Actor } from "@catalyst-v2/core/identity";
import {
  decideClearance,
  getPlacement,
  listAdviserAnnouncements,
  listAdviserPlacements,
  listClearances,
  listNarrativeHistory,
  listPlacements,
  listWarSubmissions,
  listWarWeeks,
  readAdviserPlacement,
  readAdviserQueue,
  readWarWeek,
  removeAnnouncement,
  updateAnnouncement,
} from "@catalyst-v2/core/placements";
import { configureRequirementSubmissionMode } from "@catalyst-v2/core/requirements";
import type { Database } from "@catalyst-v2/db";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

interface BaseSeed {
  readonly activeAdviser: Actor;
  readonly activeAdviserId: bigint;
  readonly adminId: bigint;
  readonly companyId: bigint;
  readonly institutionId: bigint;
  readonly institutionSlugId: string;
  readonly otherProgramId: bigint;
  readonly otherSectionId: bigint;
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

  const otherProgram = await db.orm.public.Program.create({
    abbreviation: "BSCS",
    institutionId: institution,
    name: "BS Computer Science",
    ojtStartYear: 4,
    requiredHoursDefault: 486,
    slug: "bscs",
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

  const otherSection = await db.orm.public.Section.create({
    generatedName: "BSCS 4-A",
    programId: otherProgram.id,
    sectionIdentifier: "A",
    slug: "bscs-4a",
    termId: term.id,
    yearLevel: 4,
  });

  const company = await db.orm.public.Company.create({
    address: "Cebu City",
    contactEmail: "hr@scope-audit.test",
    contactPhone: "032-123-4567",
    industry: "Information Technology",
    institutionId: institution,
    registeredName: "Scope Audit Host",
    slug: "scope-audit-host",
    source: "employer_registered",
    status: "verified",
  });

  const adviser = await db.orm.public.User.create({
    email: "active-adviser@scope-audit.test",
    givenName: "Ada",
    institutionId: institution,
    name: "Ada Active",
    role: "adviser",
    slug: "adviser-active",
    status: "active",
    surname: "Active",
  });

  await db.orm.public.AdviserAssignment.create({
    adviserId: adviser.id,
    assignedById: BigInt(admin.userId),
    programId: program.id,
    sectionId: section.id,
    slug: "assignment-active",
    termId: term.id,
  });

  return {
    activeAdviser: {
      assignmentId: adviser.slug,
      role: "adviser",
      scopeId: institutionId,
      scopeType: "institution",
      userId: String(adviser.id),
    } satisfies Actor,
    activeAdviserId: adviser.id,
    adminId: BigInt(admin.userId),
    companyId: company.id,
    institutionId: institution,
    institutionSlugId: institutionId,
    otherProgramId: otherProgram.id,
    otherSectionId: otherSection.id,
    programId: program.id,
    sectionId: section.id,
    termId: term.id,
  } satisfies BaseSeed;
};

const makeAdviser = async (
  db: Database,
  base: BaseSeed,
  input: {
    email: string;
    name: string;
    programId: bigint | null;
    revoked?: boolean;
    sectionId: bigint | null;
    slug: string;
  }
) => {
  const user = await db.orm.public.User.create({
    email: input.email,
    givenName: input.name.split(" ")[0] ?? input.name,
    institutionId: base.institutionId,
    name: input.name,
    role: "adviser",
    slug: input.slug,
    status: "active",
    surname: input.name.split(" ").at(-1) ?? input.name,
  });

  await db.orm.public.AdviserAssignment.create({
    adviserId: user.id,
    assignedById: base.adminId,
    programId: input.programId,
    revokedAt: input.revoked === true ? new Date() : null,
    sectionId: input.sectionId,
    slug: `assignment-${input.slug}`,
    status: input.revoked === true ? "revoked" : "active",
    termId: base.termId,
  });

  return {
    actor: {
      assignmentId: user.slug,
      role: "adviser",
      scopeId: base.institutionSlugId,
      scopeType: "institution",
      userId: String(user.id),
    } satisfies Actor,
    id: user.id,
  };
};

const makePlacement = async (
  db: Database,
  base: BaseSeed,
  input: { adviserId: bigint; slug: string }
) => {
  const student = await db.orm.public.User.create({
    email: `student-${input.slug}@scope-audit.test`,
    givenName: "Mika",
    institutionId: base.institutionId,
    name: `Mika ${input.slug}`,
    role: "student",
    slug: `student-${input.slug}`,
    status: "active",
    surname: "Student",
  });

  const enrollment = await db.orm.public.Enrollment.create({
    programId: base.programId,
    sectionId: base.sectionId,
    slug: `enrollment-${input.slug}`,
    studentId: student.id,
    termId: base.termId,
    yearLevel: 4,
  });

  return await db.orm.public.Placement.create({
    adviserId: input.adviserId,
    companyId: base.companyId,
    confirmedAt: new Date("2026-11-01T00:00:00.000Z"),
    enrollmentId: enrollment.id,
    officialStartDate: "2026-11-02",
    positionTitle: `OJT Intern ${input.slug}`,
    programId: base.programId,
    requiredHoursSnapshot: 486,
    sectionId: base.sectionId,
    slug: input.slug,
    source: "internal",
    status: "active",
    studentId: student.id,
  });
};

const makeFile = async (
  db: Database,
  input: { slug: string; uploaderId: bigint }
) =>
  await db.orm.public.File.create({
    mimeType: "application/pdf",
    originalFilename: `${input.slug}.pdf`,
    scanStatus: "clean",
    sizeBytes: 2048n,
    slug: input.slug,
    storageKey: `scope-audit/${input.slug}.pdf`,
    uploadedById: input.uploaderId,
  });

const seedWork = async (
  db: Database,
  base: BaseSeed,
  placement: { id: bigint; slug: string; studentId: bigint }
) => {
  const weekFile = await makeFile(db, {
    slug: `${placement.slug}-war-file`,
    uploaderId: placement.studentId,
  });

  const report = await db.orm.public.WeeklyReport.create({
    placementId: placement.id,
    slug: `${placement.slug}-war`,
    status: "submitted",
    studentId: placement.studentId,
    submittedAt: new Date("2026-11-08T00:00:00.000Z"),
    summary: "Weekly accomplishment summary.",
    supportingFileId: weekFile.id,
    weekEndDate: "2026-11-08",
    weekStartDate: "2026-11-02",
  });

  const requirement = await db.orm.public.Requirement.create({
    allowedFileFormats: "pdf",
    createdById: base.adminId,
    isCurrent: true,
    isRequired: false,
    name: `Narrative ${placement.slug}`,
    scopeProgramId: base.programId,
    scopeSectionId: base.sectionId,
    scopeTermId: base.termId,
    scopeYearLevel: 4,
    slug: `narrative-report-${placement.slug}`,
    stage: "completion",
    submissionMode: "digital",
    versionNo: 1,
  });

  const narrativeFile = await makeFile(db, {
    slug: `${placement.slug}-narrative-file`,
    uploaderId: placement.studentId,
  });

  const narrative = await db.orm.public.DocumentSubmission.create({
    placementId: placement.id,
    requirementId: requirement.id,
    slug: `${placement.slug}-narrative`,
    status: "submitted",
    studentId: placement.studentId,
    submittedAt: new Date("2026-11-10T00:00:00.000Z"),
  });

  await db.orm.public.DocumentSubmissionVersion.create({
    fileId: narrativeFile.id,
    slug: `${placement.slug}-narrative-v1`,
    submissionId: narrative.id,
    uploadedById: placement.studentId,
    versionNo: 1,
  });

  return { narrativeSlug: narrative.slug, reportSlug: report.slug };
};

const seedClearance = async (
  db: Database,
  base: BaseSeed,
  placement: { id: bigint; slug: string; studentId: bigint }
) => {
  const requirement = await db.orm.public.Requirement.create({
    allowedFileFormats: "pdf",
    createdById: base.adminId,
    isCurrent: true,
    isRequired: true,
    name: `Clearance folder ${placement.slug}`,
    scopeProgramId: base.programId,
    scopeSectionId: base.sectionId,
    scopeTermId: base.termId,
    scopeYearLevel: 4,
    slug: `clearance-folder-${placement.slug}`,
    stage: "pre_deployment",
    submissionMode: "digital",
    versionNo: 1,
  });

  const file = await makeFile(db, {
    slug: `${placement.slug}-clearance-file`,
    uploaderId: placement.studentId,
  });

  const submission = await db.orm.public.DocumentSubmission.create({
    placementId: placement.id,
    requirementId: requirement.id,
    slug: `${placement.slug}-clearance`,
    status: "submitted",
    studentId: placement.studentId,
    submittedAt: new Date("2026-11-12T00:00:00.000Z"),
  });

  await db.orm.public.DocumentSubmissionVersion.create({
    fileId: file.id,
    slug: `${placement.slug}-clearance-v1`,
    submissionId: submission.id,
    submissionNotes: "revision=1",
    uploadedById: placement.studentId,
    versionNo: 1,
  });

  return submission;
};

const seedAnnouncement = async (
  db: Database,
  base: BaseSeed,
  input: {
    authorId: bigint;
    programId?: bigint | null;
    sectionId?: bigint | null;
    slug: string;
    termId?: bigint | null;
  }
) =>
  await db.orm.public.Announcement.create({
    authorId: input.authorId,
    body: "Please review the updated internship requirements.",
    programId: input.programId ?? base.programId,
    publishAt: new Date("2026-11-01T00:00:00.000Z"),
    scopeType: "section",
    sectionId: input.sectionId ?? base.sectionId,
    slug: input.slug,
    status: "published",
    termId: input.termId ?? base.termId,
    title: "Initial announcement title",
    yearLevel: 4,
  });

const timeRecord = (
  placement: { id: bigint; slug: string; studentId: bigint },
  slug: string,
  renderedMinutes: number | null,
  status: "approved" | "submitted" | "rejected" | "draft" | "voided"
) => ({
  breakMinutes: 0,
  placementId: placement.id,
  renderedMinutes,
  slug: `${placement.slug}-${slug}`,
  status,
  studentId: placement.studentId,
  timeIn: new Date("2026-11-02T00:00:00.000Z"),
  timeOut: new Date("2026-11-02T08:00:00.000Z"),
  workDate: "2026-11-02",
});

const makeRequirement = async (
  db: Database,
  base: BaseSeed,
  input: {
    scopeProgramId?: bigint | null;
    scopeSectionId?: bigint | null;
    scopeTermId?: bigint | null;
    scopeYearLevel?: number | null;
    slug: string;
  }
) =>
  await db.orm.public.Requirement.create({
    allowedFileFormats: "pdf",
    createdById: base.adminId,
    instructions: "Submit the school requirement.",
    isCurrent: true,
    isRequired: true,
    name: `Requirement ${input.slug}`,
    scopeProgramId:
      input.scopeProgramId === undefined
        ? base.programId
        : input.scopeProgramId,
    scopeSectionId:
      input.scopeSectionId === undefined
        ? base.sectionId
        : input.scopeSectionId,
    scopeTermId:
      input.scopeTermId === undefined ? base.termId : input.scopeTermId,
    scopeYearLevel:
      input.scopeYearLevel === undefined ? 4 : input.scopeYearLevel,
    slug: input.slug,
    stage: "pre_deployment",
    submissionMode: "digital",
    versionNo: 1,
  });

describe("permission scope audit for placements and requirements", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("scopes adviser placement lists, details, queue and work history to active assignments", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const revoked = await makeAdviser(db, base, {
        email: "revoked-adviser@scope-audit.test",
        name: "Rita Revoked",
        programId: base.programId,
        revoked: true,
        sectionId: base.sectionId,
        slug: "adviser-revoked",
      });

      const wrongProgram = await makeAdviser(db, base, {
        email: "wrong-program-adviser@scope-audit.test",
        name: "Owen Wrong",
        programId: base.otherProgramId,
        sectionId: base.otherSectionId,
        slug: "adviser-wrong-program",
      });

      const activePlacement = await makePlacement(db, base, {
        adviserId: base.activeAdviserId,
        slug: "active-placement",
      });

      const revokedPlacement = await makePlacement(db, base, {
        adviserId: revoked.id,
        slug: "revoked-placement",
      });

      const wrongPlacement = await makePlacement(db, base, {
        adviserId: wrongProgram.id,
        slug: "wrong-program-placement",
      });

      const activeWork = await seedWork(db, base, activePlacement);
      const revokedWork = await seedWork(db, base, revokedPlacement);
      const wrongWork = await seedWork(db, base, wrongPlacement);

      const activeList = await run(
        listPlacements({ actor: base.activeAdviser, search: "" })
      );

      const activeDirect = await run(
        outcomeOf(
          getPlacement({
            actor: base.activeAdviser,
            placementId: activePlacement.slug,
          })
        )
      );

      const activeAdviserList = await run(
        listAdviserPlacements({ actor: base.activeAdviser })
      );

      const activeAdviserDetail = await run(
        outcomeOf(
          readAdviserPlacement({
            actor: base.activeAdviser,
            placementId: activePlacement.slug,
          })
        )
      );

      const activeQueue = await run(
        readAdviserQueue({ actor: base.activeAdviser })
      );

      const activeWeeks = await run(
        listWarWeeks({
          actor: base.activeAdviser,
          placementId: activePlacement.slug,
        })
      );

      const activeWeek = await run(
        outcomeOf(
          readWarWeek({
            actor: base.activeAdviser,
            reportId: activeWork.reportSlug,
          })
        )
      );

      const activeRevisions = await run(
        listWarSubmissions({
          actor: base.activeAdviser,
          reportId: activeWork.reportSlug,
        })
      );

      const activeNarratives = await run(
        listNarrativeHistory({
          actor: base.activeAdviser,
          placementId: activePlacement.slug,
        })
      );

      const revokedList = await run(
        listPlacements({ actor: revoked.actor, search: "" })
      );

      const revokedDirect = await run(
        outcomeOf(
          getPlacement({
            actor: revoked.actor,
            placementId: revokedPlacement.slug,
          })
        )
      );

      const revokedAdviserList = await run(
        listAdviserPlacements({ actor: revoked.actor })
      );

      const revokedAdviserDetail = await run(
        outcomeOf(
          readAdviserPlacement({
            actor: revoked.actor,
            placementId: revokedPlacement.slug,
          })
        )
      );

      const revokedQueue = await run(
        readAdviserQueue({ actor: revoked.actor })
      );

      const revokedWeeks = await run(
        outcomeOf(
          listWarWeeks({
            actor: revoked.actor,
            placementId: revokedPlacement.slug,
          })
        )
      );

      const revokedWeek = await run(
        outcomeOf(
          readWarWeek({
            actor: revoked.actor,
            reportId: revokedWork.reportSlug,
          })
        )
      );

      const revokedRevisions = await run(
        outcomeOf(
          listWarSubmissions({
            actor: revoked.actor,
            reportId: revokedWork.reportSlug,
          })
        )
      );

      const revokedNarratives = await run(
        listNarrativeHistory({
          actor: revoked.actor,
          placementId: revokedPlacement.slug,
        })
      );

      const wrongList = await run(
        listPlacements({ actor: wrongProgram.actor, search: "" })
      );

      const wrongDirect = await run(
        outcomeOf(
          getPlacement({
            actor: wrongProgram.actor,
            placementId: wrongPlacement.slug,
          })
        )
      );

      const wrongAdviserList = await run(
        listAdviserPlacements({ actor: wrongProgram.actor })
      );

      const wrongAdviserDetail = await run(
        outcomeOf(
          readAdviserPlacement({
            actor: wrongProgram.actor,
            placementId: wrongPlacement.slug,
          })
        )
      );

      const wrongQueue = await run(
        readAdviserQueue({ actor: wrongProgram.actor })
      );

      const wrongWeeks = await run(
        outcomeOf(
          listWarWeeks({
            actor: wrongProgram.actor,
            placementId: wrongPlacement.slug,
          })
        )
      );

      const wrongWeek = await run(
        outcomeOf(
          readWarWeek({
            actor: wrongProgram.actor,
            reportId: wrongWork.reportSlug,
          })
        )
      );

      const wrongRevisions = await run(
        outcomeOf(
          listWarSubmissions({
            actor: wrongProgram.actor,
            reportId: wrongWork.reportSlug,
          })
        )
      );

      const wrongNarratives = await run(
        listNarrativeHistory({
          actor: wrongProgram.actor,
          placementId: wrongPlacement.slug,
        })
      );

      expect({
        active: {
          adviserDetail: activeAdviserDetail.code,
          adviserList: activeAdviserList.map((row) => row.id),
          direct: activeDirect.code,
          narratives: activeNarratives.map((row) => row.id),
          placements: activeList.map((row) => row.id),
          queue: {
            narratives: activeQueue.narratives.map((row) => row.placementId),
            war: activeQueue.war.map((row) => row.placementId),
          },
          revisions: activeRevisions.map((row) => row.id),
          week: activeWeek.code,
          weeks: activeWeeks.map((row) => row.id),
        },
        revoked: {
          adviserDetail: revokedAdviserDetail.code,
          adviserList: revokedAdviserList.map((row) => row.id),
          direct: revokedDirect.code,
          narratives: revokedNarratives.map((row) => row.id),
          placements: revokedList.map((row) => row.id),
          queue: {
            narratives: revokedQueue.narratives.length,
            war: revokedQueue.war.length,
          },
          revisions: revokedRevisions.code,
          week: revokedWeek.code,
          weeks: revokedWeeks.code,
        },
        wrongProgram: {
          adviserDetail: wrongAdviserDetail.code,
          adviserList: wrongAdviserList.map((row) => row.id),
          direct: wrongDirect.code,
          narratives: wrongNarratives.map((row) => row.id),
          placements: wrongList.map((row) => row.id),
          queue: {
            narratives: wrongQueue.narratives.length,
            war: wrongQueue.war.length,
          },
          revisions: wrongRevisions.code,
          week: wrongWeek.code,
          weeks: wrongWeeks.code,
        },
      }).toStrictEqual({
        active: {
          adviserDetail: "ok",
          adviserList: ["active-placement"],
          direct: "ok",
          narratives: [activeWork.narrativeSlug],
          placements: ["active-placement"],
          queue: {
            narratives: ["active-placement"],
            war: ["active-placement"],
          },
          revisions: [activeWork.reportSlug],
          week: "ok",
          weeks: [activeWork.reportSlug],
        },
        revoked: {
          adviserDetail: "NOT_FOUND",
          adviserList: [],
          direct: "NOT_FOUND",
          narratives: [],
          placements: [],
          queue: { narratives: 0, war: 0 },
          revisions: "NOT_FOUND",
          week: "NOT_FOUND",
          weeks: "NOT_FOUND",
        },
        wrongProgram: {
          adviserDetail: "NOT_FOUND",
          adviserList: [],
          direct: "NOT_FOUND",
          narratives: [],
          placements: [],
          queue: { narratives: 0, war: 0 },
          revisions: "NOT_FOUND",
          week: "NOT_FOUND",
          weeks: "NOT_FOUND",
        },
      });
    });
  });

  it("scopes adviser clearance lists and decisions to active assignments", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const revoked = await makeAdviser(db, base, {
        email: "revoked-clearance@scope-audit.test",
        name: "Rita Revoked",
        programId: base.programId,
        revoked: true,
        sectionId: base.sectionId,
        slug: "adviser-revoked-clearance",
      });

      const wrongProgram = await makeAdviser(db, base, {
        email: "wrong-clearance@scope-audit.test",
        name: "Owen Wrong",
        programId: base.otherProgramId,
        sectionId: base.otherSectionId,
        slug: "adviser-wrong-clearance",
      });

      const activePlacement = await makePlacement(db, base, {
        adviserId: base.activeAdviserId,
        slug: "active-clearance-placement",
      });

      const revokedPlacement = await makePlacement(db, base, {
        adviserId: revoked.id,
        slug: "revoked-clearance-placement",
      });

      const wrongPlacement = await makePlacement(db, base, {
        adviserId: wrongProgram.id,
        slug: "wrong-clearance-placement",
      });

      const activeClearance = await seedClearance(db, base, activePlacement);
      const revokedClearance = await seedClearance(db, base, revokedPlacement);
      const wrongClearance = await seedClearance(db, base, wrongPlacement);

      const activeList = await run(
        listClearances({ actor: base.activeAdviser, status: "pending" })
      );

      const activeDecision = await run(
        outcomeOf(
          decideClearance({
            actor: base.activeAdviser,
            clearanceId: activeClearance.slug,
            decision: "return",
            expectedRevision: 1,
            reason: "The MOA seal is not visible.",
          })
        )
      );

      const revokedList = await run(
        listClearances({ actor: revoked.actor, status: "pending" })
      );

      const revokedDecision = await run(
        outcomeOf(
          decideClearance({
            actor: revoked.actor,
            clearanceId: revokedClearance.slug,
            decision: "return",
            expectedRevision: 1,
            reason: "The MOA seal is not visible.",
          })
        )
      );

      const wrongList = await run(
        listClearances({ actor: wrongProgram.actor, status: "pending" })
      );

      const wrongDecision = await run(
        outcomeOf(
          decideClearance({
            actor: wrongProgram.actor,
            clearanceId: wrongClearance.slug,
            decision: "return",
            expectedRevision: 1,
            reason: "The MOA seal is not visible.",
          })
        )
      );

      expect({
        active: {
          decision: activeDecision.code,
          list: activeList.map((row) => row.id),
        },
        revoked: {
          decision: revokedDecision.code,
          list: revokedList.map((row) => row.id),
        },
        wrongProgram: {
          decision: wrongDecision.code,
          list: wrongList.map((row) => row.id),
        },
      }).toStrictEqual({
        active: {
          decision: "ok",
          list: [activeClearance.slug],
        },
        revoked: {
          decision: "NOT_FOUND",
          list: [],
        },
        wrongProgram: {
          decision: "NOT_FOUND",
          list: [],
        },
      });
    });
  });

  it("scopes adviser announcement updates and removals to active assignments", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const revoked = await makeAdviser(db, base, {
        email: "revoked-notice@scope-audit.test",
        name: "Rita Revoked",
        programId: base.programId,
        revoked: true,
        sectionId: base.sectionId,
        slug: "adviser-revoked-notice",
      });

      const activeNotice = await seedAnnouncement(db, base, {
        authorId: base.activeAdviserId,
        slug: "active-notice",
      });

      const activeRemovable = await seedAnnouncement(db, base, {
        authorId: base.activeAdviserId,
        slug: "active-removable-notice",
      });

      const mismatchedNotice = await seedAnnouncement(db, base, {
        authorId: base.activeAdviserId,
        programId: base.otherProgramId,
        sectionId: base.otherSectionId,
        slug: "mismatched-notice",
      });

      const revokedNotice = await seedAnnouncement(db, base, {
        authorId: revoked.id,
        slug: "revoked-notice",
      });

      const activeList = await run(
        listAdviserAnnouncements({ actor: base.activeAdviser })
      );

      const activeUpdate = await run(
        updateAnnouncement({
          actor: base.activeAdviser,
          announcementId: activeNotice.slug,
          title: "Updated announcement title",
        })
      );

      const activeRemove = await run(
        removeAnnouncement({
          actor: base.activeAdviser,
          announcementId: activeRemovable.slug,
          reason: "Superseded by an updated notice.",
        })
      );

      const mismatchedUpdate = await run(
        outcomeOf(
          updateAnnouncement({
            actor: base.activeAdviser,
            announcementId: mismatchedNotice.slug,
            title: "Updated mismatched title",
          })
        )
      );

      const mismatchedRemove = await run(
        outcomeOf(
          removeAnnouncement({
            actor: base.activeAdviser,
            announcementId: mismatchedNotice.slug,
            reason: "Superseded by an updated notice.",
          })
        )
      );

      const revokedUpdate = await run(
        outcomeOf(
          updateAnnouncement({
            actor: revoked.actor,
            announcementId: revokedNotice.slug,
            title: "Updated revoked title",
          })
        )
      );

      const revokedRemove = await run(
        outcomeOf(
          removeAnnouncement({
            actor: revoked.actor,
            announcementId: revokedNotice.slug,
            reason: "Superseded by an updated notice.",
          })
        )
      );

      expect({
        active: {
          list: activeList.map((row) => row.id).toSorted(),
          remove: activeRemove.status,
          update: activeUpdate.title,
        },
        mismatched: {
          remove: mismatchedRemove.code,
          update: mismatchedUpdate.code,
        },
        revoked: {
          remove: revokedRemove.code,
          update: revokedUpdate.code,
        },
      }).toStrictEqual({
        active: {
          list: ["active-notice", "active-removable-notice"],
          remove: "removed",
          update: "Updated announcement title",
        },
        mismatched: {
          remove: "NOT_FOUND",
          update: "NOT_FOUND",
        },
        revoked: {
          remove: "NOT_FOUND",
          update: "NOT_FOUND",
        },
      });
    });
  });

  it("requires an active assignment matching requirement scope for submission mode changes", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const revoked = await makeAdviser(db, base, {
        email: "revoked-mode@scope-audit.test",
        name: "Rita Revoked",
        programId: base.programId,
        revoked: true,
        sectionId: base.sectionId,
        slug: "adviser-revoked-mode",
      });

      const wrongProgram = await makeAdviser(db, base, {
        email: "wrong-mode@scope-audit.test",
        name: "Owen Wrong",
        programId: base.otherProgramId,
        sectionId: base.otherSectionId,
        slug: "adviser-wrong-mode",
      });

      const wrongSection = await makeAdviser(db, base, {
        email: "wrong-section-mode@scope-audit.test",
        name: "Sofia Section",
        programId: null,
        sectionId: base.otherSectionId,
        slug: "adviser-wrong-section-mode",
      });

      const matching = await makeRequirement(db, base, {
        slug: "requirement-matching",
      });

      const crossProgram = await makeRequirement(db, base, {
        scopeProgramId: base.otherProgramId,
        scopeSectionId: base.otherSectionId,
        slug: "requirement-cross-program",
      });

      const programWide = await makeRequirement(db, base, {
        scopeSectionId: null,
        slug: "requirement-program-wide",
      });

      const global = await makeRequirement(db, base, {
        scopeProgramId: null,
        scopeSectionId: null,
        scopeTermId: null,
        scopeYearLevel: null,
        slug: "requirement-global",
      });

      const activeAllowed = await run(
        configureRequirementSubmissionMode({
          actor: base.activeAdviser,
          mode: "physical",
          requirementSlug: matching.slug,
        })
      );

      const wrongProgramDenied = await run(
        outcomeOf(
          configureRequirementSubmissionMode({
            actor: base.activeAdviser,
            mode: "both",
            requirementSlug: crossProgram.slug,
          })
        )
      );

      const globalDenied = await run(
        outcomeOf(
          configureRequirementSubmissionMode({
            actor: base.activeAdviser,
            mode: "both",
            requirementSlug: global.slug,
          })
        )
      );

      const wrongSectionProgramDenied = await run(
        outcomeOf(
          configureRequirementSubmissionMode({
            actor: wrongSection.actor,
            mode: "both",
            requirementSlug: programWide.slug,
          })
        )
      );

      const wrongProgramDeniedForOwnScope = await run(
        outcomeOf(
          configureRequirementSubmissionMode({
            actor: wrongProgram.actor,
            mode: "both",
            requirementSlug: matching.slug,
          })
        )
      );

      const revokedDenied = await run(
        outcomeOf(
          configureRequirementSubmissionMode({
            actor: revoked.actor,
            mode: "both",
            requirementSlug: matching.slug,
          })
        )
      );

      const stored = await db.orm.public.Requirement.select(
        "slug",
        "submissionMode"
      )
        .where((x) =>
          x.slug.in([
            matching.slug,
            crossProgram.slug,
            programWide.slug,
            global.slug,
          ])
        )
        .all();

      const modeBySlug = new Map(
        stored.map((row) => [row.slug, row.submissionMode] as const)
      );

      expect({
        activeAllowed: activeAllowed.mode,
        globalDenied: globalDenied.code,
        modes: {
          crossProgram: modeBySlug.get(crossProgram.slug),
          global: modeBySlug.get(global.slug),
          matching: modeBySlug.get(matching.slug),
          programWide: modeBySlug.get(programWide.slug),
        },
        revokedDenied: revokedDenied.code,
        wrongProgramDenied: wrongProgramDenied.code,
        wrongProgramDeniedForOwnScope: wrongProgramDeniedForOwnScope.code,
        wrongSectionProgramDenied: wrongSectionProgramDenied.code,
      }).toStrictEqual({
        activeAllowed: "physical",
        globalDenied: "NOT_FOUND",
        modes: {
          crossProgram: "digital",
          global: "digital",
          matching: "physical",
          programWide: "digital",
        },
        revokedDenied: "NOT_FOUND",
        wrongProgramDenied: "NOT_FOUND",
        wrongProgramDeniedForOwnScope: "NOT_FOUND",
        wrongSectionProgramDenied: "NOT_FOUND",
      });
    });
  });

  it("sums approved narrative minutes with carry-over across queue and history placements", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const first = await makePlacement(db, base, {
        adviserId: base.activeAdviserId,
        slug: "queue-minutes-first",
      });

      const second = await makePlacement(db, base, {
        adviserId: base.activeAdviserId,
        slug: "queue-minutes-second",
      });

      await db.orm.public.Placement.where({ id: first.id }).updateFirst({
        carryOverMinutes: 30,
      });
      await db.orm.public.Placement.where({ id: second.id }).updateFirst({
        carryOverMinutes: 15,
      });

      await db.orm.public.TimeRecord.createAll([
        timeRecord(first, "approved-a", 60, "approved"),
        timeRecord(first, "approved-b", 90, "approved"),
        timeRecord(first, "approved-null", null, "approved"),
        timeRecord(first, "submitted", 500, "submitted"),
        timeRecord(first, "rejected", 400, "rejected"),
        timeRecord(first, "draft", 300, "draft"),
        timeRecord(second, "approved", 120, "approved"),
        timeRecord(second, "voided", 50, "voided"),
      ]);

      const requirement = await db.orm.public.Requirement.create({
        allowedFileFormats: "pdf",
        createdById: base.adminId,
        isCurrent: true,
        isRequired: false,
        name: "Narrative queue minutes",
        scopeProgramId: base.programId,
        scopeSectionId: base.sectionId,
        scopeTermId: base.termId,
        scopeYearLevel: 4,
        slug: "narrative-report-minutes",
        stage: "completion",
        submissionMode: "digital",
        versionNo: 1,
      });

      const narrative = async (
        placement: { id: bigint; slug: string; studentId: bigint },
        slug: string,
        status: "submitted" | "under_review" | "approved",
        submittedAt: string
      ) => {
        const file = await makeFile(db, {
          slug: `${slug}-file`,
          uploaderId: placement.studentId,
        });

        const submittedDate = new Date(submittedAt);

        const submission = await db.orm.public.DocumentSubmission.create({
          createdAt: submittedDate,
          placementId: placement.id,
          requirementId: requirement.id,
          slug,
          status,
          studentId: placement.studentId,
          submittedAt: submittedDate,
        });

        await db.orm.public.DocumentSubmissionVersion.create({
          fileId: file.id,
          slug: `${slug}-v1`,
          submissionId: submission.id,
          uploadedById: placement.studentId,
          versionNo: 1,
        });
      };

      await narrative(
        first,
        "narrative-first-late",
        "submitted",
        "2026-11-10T00:00:00.000Z"
      );
      await narrative(
        first,
        "narrative-first-early",
        "under_review",
        "2026-11-09T00:00:00.000Z"
      );
      await narrative(
        first,
        "narrative-first-approved",
        "approved",
        "2026-11-08T00:00:00.000Z"
      );
      await narrative(
        second,
        "narrative-second",
        "submitted",
        "2026-11-11T00:00:00.000Z"
      );

      const queue = await run(readAdviserQueue({ actor: base.activeAdviser }));

      const history = await run(
        listNarrativeHistory({
          actor: base.activeAdviser,
          placementId: first.slug,
        })
      );

      expect({
        history: history.map((row) => ({
          id: row.id,
          recordedMinutes: row.recordedMinutes,
        })),
        queue: queue.narratives.map((row) => ({
          id: row.id,
          placementId: row.placementId,
          recordedMinutes: row.recordedMinutes,
        })),
      }).toStrictEqual({
        history: [
          {
            id: "narrative-first-approved",
            recordedMinutes: 180,
          },
          {
            id: "narrative-first-early",
            recordedMinutes: 180,
          },
          {
            id: "narrative-first-late",
            recordedMinutes: 180,
          },
        ],
        queue: [
          {
            id: "narrative-first-early",
            placementId: first.slug,
            recordedMinutes: 180,
          },
          {
            id: "narrative-first-late",
            placementId: first.slug,
            recordedMinutes: 180,
          },
          {
            id: "narrative-second",
            placementId: second.slug,
            recordedMinutes: 135,
          },
        ],
      });
    });
  });

  it("sums approved placement minutes in SQL with the same adviser placement fields", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const first = await makePlacement(db, base, {
        adviserId: base.activeAdviserId,
        slug: "placement-minutes-first",
      });

      const second = await makePlacement(db, base, {
        adviserId: base.activeAdviserId,
        slug: "placement-minutes-second",
      });

      await db.orm.public.Placement.where({ id: first.id }).updateFirst({
        carryOverMinutes: 30,
      });
      await db.orm.public.Placement.where({ id: second.id }).updateFirst({
        carryOverMinutes: 15,
      });

      await db.orm.public.TimeRecord.createAll([
        timeRecord(first, "approved-a", 60, "approved"),
        timeRecord(first, "approved-b", 90, "approved"),
        timeRecord(first, "approved-null", null, "approved"),
        timeRecord(first, "submitted", 500, "submitted"),
        timeRecord(first, "rejected", 400, "rejected"),
        timeRecord(first, "draft", 300, "draft"),
        timeRecord(second, "approved", 120, "approved"),
        timeRecord(second, "voided", 50, "voided"),
      ]);

      await db.orm.public.WeeklyReport.create({
        placementId: first.id,
        slug: "placement-minutes-war",
        status: "submitted",
        studentId: first.studentId,
        submittedAt: new Date("2026-11-12T00:00:00.000Z"),
        summary: "",
        weekEndDate: "2026-11-15",
        weekStartDate: "2026-11-09",
      });

      const rows = await run(
        listAdviserPlacements({ actor: base.activeAdviser })
      );

      const summary = rows
        .map((row) => ({
          companyName: row.companyName,
          hours: row.hours,
          id: row.id,
          narrativeStatus: row.narrativeStatus,
          programCode: row.programCode,
          sectionCourseCode: row.sectionCourseCode,
          status: row.status,
          studentName: row.studentName,
          warInReview: row.warInReview,
        }))
        .toSorted((left, right) => left.id.localeCompare(right.id));

      expect(summary).toStrictEqual([
        {
          companyName: "Scope Audit Host",
          hours: { recordedMinutes: 180, targetMinutes: 29_160 },
          id: first.slug,
          narrativeStatus: "none",
          programCode: "BSIS",
          sectionCourseCode: "BSIS 4-A",
          status: "active",
          studentName: "Mika placement-minutes-first",
          warInReview: 1,
        },
        {
          companyName: "Scope Audit Host",
          hours: { recordedMinutes: 135, targetMinutes: 29_160 },
          id: second.slug,
          narrativeStatus: "none",
          programCode: "BSIS",
          sectionCourseCode: "BSIS 4-A",
          status: "active",
          studentName: "Mika placement-minutes-second",
          warInReview: 0,
        },
      ]);
    });
  });

  it("bounds adviser queue previews while keeping total counts and order", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedBase(db);

      const first = await makePlacement(db, base, {
        adviserId: base.activeAdviserId,
        slug: "queue-bounds-first",
      });
      const second = await makePlacement(db, base, {
        adviserId: base.activeAdviserId,
        slug: "queue-bounds-second",
      });

      const requirement = await db.orm.public.Requirement.create({
        allowedFileFormats: "pdf",
        createdById: base.adminId,
        isCurrent: true,
        isRequired: false,
        name: "Narrative queue bounds",
        scopeProgramId: base.programId,
        scopeSectionId: base.sectionId,
        scopeTermId: base.termId,
        scopeYearLevel: 4,
        slug: "narrative-report-queue-bounds",
        stage: "completion",
        submissionMode: "digital",
        versionNo: 1,
      });

      const addNarrative = async (
        placement: { id: bigint; slug: string; studentId: bigint },
        slug: string,
        status: "submitted" | "under_review",
        submittedAt: string
      ) => {
        const file = await makeFile(db, {
          slug: `${slug}-file`,
          uploaderId: placement.studentId,
        });
        const date = new Date(submittedAt);
        const submission = await db.orm.public.DocumentSubmission.create({
          createdAt: date,
          placementId: placement.id,
          requirementId: requirement.id,
          slug,
          status,
          studentId: placement.studentId,
          submittedAt: date,
        });

        await db.orm.public.DocumentSubmissionVersion.create({
          fileId: file.id,
          slug: `${slug}-v1`,
          submissionId: submission.id,
          uploadedById: placement.studentId,
          versionNo: 1,
        });
      };

      await addNarrative(
        first,
        "bounds-narrative-1",
        "submitted",
        "2026-11-10T00:00:00.000Z"
      );
      await addNarrative(
        second,
        "bounds-narrative-2",
        "under_review",
        "2026-11-09T00:00:00.000Z"
      );
      await addNarrative(
        first,
        "bounds-narrative-3",
        "submitted",
        "2026-11-11T00:00:00.000Z"
      );

      const addReport = async (
        placement: { id: bigint; slug: string; studentId: bigint },
        slug: string,
        index: number
      ) => {
        const weekStart = new Date("2026-09-07T00:00:00.000Z");
        weekStart.setUTCDate(weekStart.getUTCDate() + index * 7);
        const weekEnd = new Date(weekStart);
        weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);

        await db.orm.public.WeeklyReport.create({
          placementId: placement.id,
          slug,
          status: "submitted",
          studentId: placement.studentId,
          submittedAt: weekEnd,
          summary: "",
          weekEndDate: weekEnd.toISOString().slice(0, 10),
          weekStartDate: weekStart.toISOString().slice(0, 10),
        });
      };

      await addReport(first, "bounds-war-1", 0);
      await addReport(second, "bounds-war-2", 1);
      await addReport(first, "bounds-war-3", 2);
      await addReport(second, "bounds-war-4", 3);

      const full = await run(readAdviserQueue({ actor: base.activeAdviser }));
      const limited = await run(
        readAdviserQueue({ actor: base.activeAdviser, limit: 2 })
      );
      const wide = await run(
        readAdviserQueue({ actor: base.activeAdviser, limit: 10 })
      );

      expect({
        fullCounts: full.counts,
        fullWar: full.war.map((row) => row.id),
        limited,
        limitedCounts: limited.counts,
        wideCounts: wide.counts,
        wideWar: wide.war.map((row) => row.id),
      }).toStrictEqual({
        fullCounts: { narratives: 3, war: 4 },
        fullWar: [
          "bounds-war-1",
          "bounds-war-2",
          "bounds-war-3",
          "bounds-war-4",
        ],
        limited: {
          counts: { narratives: 3, war: 4 },
          narratives: full.narratives.slice(0, 2),
          war: full.war.slice(0, 2),
        },
        limitedCounts: { narratives: 3, war: 4 },
        wideCounts: { narratives: 3, war: 4 },
        wideWar: [
          "bounds-war-1",
          "bounds-war-2",
          "bounds-war-3",
          "bounds-war-4",
        ],
      });
    });
  });
});
