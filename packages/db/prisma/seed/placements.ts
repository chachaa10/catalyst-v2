import type { Database } from "../../src/index";
import type { Prisma } from "../generated/client";
import {
  CompletionStatus,
  DocumentType,
  EvaluationRole,
  PlacementStatus,
  ScanStatus,
  TimeEntryStatus,
  WeeklyReportStatus,
} from "../generated/client";
import {
  DEFAULT_OJT_MINUTES,
  EVALUATIONS,
  PLACEMENTS,
  WEEKLY_REPORTS,
} from "./fixtures";
import type { ApplicationView, CompanyView } from "./types";
import { addDays, getOrThrow, newId, startOfUtcWeek } from "./utils";

interface PlacementSeed {
  application: ApplicationView;
  company: CompanyView;
  id: string;
}

const timeEntryRowsFor = (
  placement: PlacementSeed,
  now: Date
): Prisma.TimeEntryCreateManyInput[] => {
  const rows: Prisma.TimeEntryCreateManyInput[] = [];

  for (let offset = -20; offset <= 0; offset += 1) {
    const entryDate = addDays(now, offset);
    const weekday = entryDate.getUTCDay();

    if (weekday === 0 || weekday === 6) {
      continue;
    }

    const startsAt = new Date(
      Date.UTC(
        entryDate.getUTCFullYear(),
        entryDate.getUTCMonth(),
        entryDate.getUTCDate(),
        8
      )
    );
    const endsAt = new Date(startsAt.getTime() + 9 * 60 * 60 * 1000);

    rows.push({
      breakMinutes: 60,
      decidedAt: endsAt,
      decidedById: placement.company.employer.id,
      endsAt,
      entryDate,
      id: newId(),
      minutes: 480,
      placementId: placement.id,
      rejectionReason: null,
      startsAt,
      status: TimeEntryStatus.approved,
      submittedAt: endsAt,
      task: "Support daily operations and complete assigned tasks.",
    });
  }

  return rows;
};

const seedReports = async (
  db: Database,
  placements: Map<string, PlacementSeed>,
  now: Date
): Promise<void> => {
  const documentRows: Prisma.DocumentCreateManyInput[] = [];
  const reportRows: Prisma.WeeklyReportCreateManyInput[] = [];

  for (const fixture of WEEKLY_REPORTS) {
    const placement = getOrThrow(placements, fixture.placementKey);
    const weekStart = startOfUtcWeek(addDays(now, fixture.weekOffset));
    const weekEnd = addDays(weekStart, 6);
    const documentId = newId();
    const decided =
      fixture.status === WeeklyReportStatus.approved ||
      fixture.status === WeeklyReportStatus.superseded;
    const week = weekStart.toISOString().slice(0, 10);

    documentRows.push({
      declaredType: "application/pdf",
      detectedType: "application/pdf",
      fileName: `weekly-${fixture.placementKey}-${week}-r${fixture.revision}.pdf`,
      id: documentId,
      ownerId: placement.application.student.user.id,
      ownerType: "user",
      scanResult: "No threats found.",
      scanStatus: ScanStatus.ready,
      sizeBytes: 112_000,
      storageKey: `seed/placements/${fixture.placementKey}/weekly-${week}-r${fixture.revision}.pdf`,
      type: DocumentType.weekly_report,
      uploadedById: placement.application.student.user.id,
    });
    reportRows.push({
      approvedMinutes: fixture.approvedMinutes,
      decidedAt: decided ? addDays(weekEnd, 2) : null,
      decidedById: decided ? placement.company.employer.id : null,
      documentId,
      employerComment: fixture.employerComment ?? null,
      employerCommentedAt: fixture.employerComment ? addDays(weekEnd, 2) : null,
      employerCommentedById: fixture.employerComment
        ? placement.company.employer.id
        : null,
      id: newId(),
      placementId: placement.id,
      rejectionReason: fixture.rejectionReason ?? null,
      revision: fixture.revision,
      status: fixture.status,
      submittedAt: addDays(weekEnd, 1),
      weekEnd,
      weekStart,
    });
  }

  await db.document.createMany({ data: documentRows });
  await db.weeklyReport.createMany({ data: reportRows });
};

const seedEvaluations = async (
  db: Database,
  placements: Map<string, PlacementSeed>,
  now: Date
): Promise<void> => {
  const evaluationRows: Prisma.EvaluationCreateManyInput[] = [];
  const scoreRows: Prisma.EvaluationScoreCreateManyInput[] = [];

  for (const fixture of EVALUATIONS) {
    const placement = getOrThrow(placements, fixture.placementKey);
    const evaluationId = newId();
    const employer = fixture.evaluatorRole === EvaluationRole.employer;

    evaluationRows.push({
      comments: fixture.comments,
      evaluatorId: employer
        ? placement.company.employer.id
        : placement.application.student.sectionCourse.adviserId,
      evaluatorRole: fixture.evaluatorRole,
      id: evaluationId,
      placementId: placement.id,
      reopenReason: null,
      reopenedAt: null,
      reopenedById: null,
      status: fixture.status,
      submittedAt:
        fixture.submittedDaysAgo === undefined
          ? null
          : addDays(now, -fixture.submittedDaysAgo),
      summaryScore: fixture.summaryScore ?? null,
    });

    for (const score of fixture.scores) {
      scoreRows.push({
        criterion: score.criterion,
        evaluationId,
        id: newId(),
        score: score.score,
      });
    }
  }

  await db.evaluation.createMany({ data: evaluationRows });
  await db.evaluationScore.createMany({ data: scoreRows });
};

const seedCompletions = async (
  db: Database,
  placements: Map<string, PlacementSeed>,
  now: Date
): Promise<void> => {
  const completedFixture = PLACEMENTS.find(
    (fixture) => fixture.status === PlacementStatus.completed
  );

  if (!completedFixture) {
    throw new Error("Seed needs one completed placement");
  }

  const completed = getOrThrow(placements, completedFixture.applicationKey);
  const { student } = completed.application;
  const formDocumentId = newId();
  const pending = getOrThrow(placements, "maria-northwind-support");

  await db.document.create({
    data: {
      declaredType: "application/pdf",
      detectedType: "application/pdf",
      fileName: `completion-${student.fixture.key}.pdf`,
      id: formDocumentId,
      ownerId: student.user.id,
      ownerType: "user",
      scanResult: "No threats found.",
      scanStatus: ScanStatus.ready,
      sizeBytes: 130_000,
      storageKey: `seed/placements/${completedFixture.applicationKey}/completion.pdf`,
      type: DocumentType.completion_form,
      uploadedById: student.user.id,
    },
  });

  await db.completion.createMany({
    data: [
      {
        adviserConfirmedAt: addDays(now, -5),
        adviserConfirmedById: student.sectionCourse.adviserId,
        employerConfirmedAt: addDays(now, -6),
        employerConfirmedById: completed.company.employer.id,
        formDocumentId,
        id: newId(),
        placementId: completed.id,
        status: CompletionStatus.completed,
      },
      {
        adviserConfirmedAt: null,
        adviserConfirmedById: null,
        employerConfirmedAt: null,
        employerConfirmedById: null,
        formDocumentId: null,
        id: newId(),
        placementId: pending.id,
        status: CompletionStatus.pending,
      },
    ],
  });
};

export const seedPlacements = async (
  db: Database,
  applications: Map<string, ApplicationView>,
  companies: Map<string, CompanyView>,
  now: Date
): Promise<void> => {
  const placements = new Map<string, PlacementSeed>();
  const placementRows: Prisma.PlacementCreateManyInput[] = [];

  for (const fixture of PLACEMENTS) {
    const application = getOrThrow(applications, fixture.applicationKey);
    const company = getOrThrow(
      companies,
      application.posting.fixture.companyKey
    );
    const id = newId();
    const completed = fixture.status === PlacementStatus.completed;

    placements.set(fixture.applicationKey, { application, company, id });
    placementRows.push({
      adviserId: application.student.sectionCourse.adviserId,
      applicationId: application.id,
      companyId: company.id,
      companyName: company.fixture.name,
      courseMinutes: DEFAULT_OJT_MINUTES,
      endedAt: completed ? addDays(now, -5) : null,
      endedById: completed ? company.employer.id : null,
      endedReason: completed ? "Required hours completed." : null,
      endsAt: addDays(now, fixture.endsOffset),
      id,
      profileId: application.student.profileId,
      programId: application.posting.programId,
      sectionCourseCode: application.student.section.code,
      sectionCourseId: application.student.sectionCourse.id,
      startsAt: addDays(now, fixture.startsOffset),
      status: fixture.status,
      studentName: application.student.fixture.name,
      supervisorName: fixture.supervisorName,
      termId: application.student.section.termId,
    });
  }

  await db.placement.createMany({ data: placementRows });

  await db.timeEntry.createMany({
    data: [...placements.values()].flatMap((placement) =>
      timeEntryRowsFor(placement, now)
    ),
  });

  await seedReports(db, placements, now);
  await seedEvaluations(db, placements, now);
  await seedCompletions(db, placements, now);
};
