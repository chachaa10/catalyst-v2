import type { Database } from "@db/index";

import type { Prisma } from "../generated/client";
import {
  ClearanceDocumentKind,
  CompletionStatus,
  DocumentType,
  EvaluationRole,
  PlacementClearanceDecision,
  ScanStatus,
  TimeEntryStatus,
  WeeklyReportStatus,
} from "../generated/client";
import { CLEARANCES } from "./ojt.fixture";
import type { ClearanceFixture } from "./ojt.fixture";
import { EVALUATIONS, WEEKLY_REPORTS } from "./seed.fixture";
import type {
  ApplicationView,
  CompanyView,
  PlacementView,
  StudentView,
} from "./types";
import { addDays, chunk, getOrThrow, newId, startOfUtcWeek } from "./utils";

export type PlacementMap = Map<string, PlacementView>;

const evidenceType: Record<ClearanceDocumentKind, DocumentType> = {
  [ClearanceDocumentKind.company_acceptance]: DocumentType.company_acceptance,
  [ClearanceDocumentKind.memorandum_of_agreement]: DocumentType.moa,
  [ClearanceDocumentKind.statement_of_co_responsibility]:
    DocumentType.statement_of_co_responsibility,
};

const timeEntryRowsFor = (placement: PlacementView, now: Date) => {
  const rows: Prisma.TimeEntryCreateManyInput[] = [];
  const employerId = placement.company?.employer.id;

  if (employerId === undefined) {
    return rows;
  }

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
      decidedById: employerId,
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
  placements: PlacementMap,
  now: Date
) => {
  const documentRows: Prisma.DocumentCreateManyInput[] = [];
  const reportRows: Prisma.WeeklyReportCreateManyInput[] = [];

  for (const fixture of WEEKLY_REPORTS) {
    const placement = getOrThrow(placements, fixture.placementKey);
    const employerId = placement.company?.employer.id;

    if (employerId === undefined) {
      throw new Error(
        `An earlier weekly report needs a company: ${fixture.placementKey}`
      );
    }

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
      ownerId: placement.student.user.id,
      ownerType: "user",
      scanResult: "No threats found.",
      scanStatus: ScanStatus.ready,
      sizeBytes: 112_000,
      storageKey: `seed/placements/${fixture.placementKey}/weekly-${week}-r${fixture.revision}.pdf`,
      type: DocumentType.weekly_report,
      uploadedById: placement.student.user.id,
    });
    reportRows.push({
      approvedHours: fixture.approvedHours,
      decidedAt: decided ? addDays(weekEnd, 2) : null,
      decidedById: decided ? employerId : null,
      documentId,
      employerComment: fixture.employerComment ?? null,
      employerCommentedAt:
        fixture.employerComment === null ||
        fixture.employerComment === undefined ||
        fixture.employerComment.length === 0
          ? null
          : addDays(weekEnd, 2),
      employerCommentedById:
        fixture.employerComment === null ||
        fixture.employerComment === undefined ||
        fixture.employerComment.length === 0
          ? null
          : employerId,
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
  placements: PlacementMap,
  now: Date
) => {
  const evaluationRows: Prisma.EvaluationCreateManyInput[] = [];
  const scoreRows: Prisma.EvaluationScoreCreateManyInput[] = [];

  for (const fixture of EVALUATIONS) {
    const placement = getOrThrow(placements, fixture.placementKey);
    const evaluationId = newId();
    const employer = fixture.evaluatorRole === EvaluationRole.employer;
    const employerId = placement.company?.employer.id;

    if (employer && employerId === undefined) {
      throw new Error(
        `An employer evaluation needs a company: ${fixture.placementKey}`
      );
    }

    evaluationRows.push({
      comments: fixture.comments,
      evaluatorId: employer
        ? (employerId ?? "")
        : placement.student.sectionCourse.adviserId,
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
  placements: PlacementMap,
  now: Date
) => {
  const completed = getOrThrow(placements, "jose-bluehorizon-ops");
  const employerId = completed.company?.employer.id;

  if (employerId === undefined) {
    throw new Error("The earlier completion record needs a company");
  }

  const { student } = completed;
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
      storageKey: `seed/placements/jose-bluehorizon-ops/completion.pdf`,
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
        employerConfirmedById: employerId,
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

const revisionRowsFor = (
  fixture: ClearanceFixture,
  student: StudentView,
  clearanceId: string,
  now: Date
) => {
  const documents: Prisma.DocumentCreateManyInput[] = [];
  const evidence: Prisma.ClearanceEvidenceCreateManyInput[] = [];
  const submissions: Prisma.ClearanceSubmissionCreateManyInput[] = [];

  for (const [index, revision] of fixture.revisions.entries()) {
    const submissionId = newId();
    const submittedAt = addDays(now, -revision.submittedDaysAgo);
    const decided = revision.decision !== PlacementClearanceDecision.in_review;
    const revisionNumber = index + 1;

    submissions.push({
      clearanceId,
      decidedAt: decided ? addDays(submittedAt, 1) : null,
      decidedById: decided ? student.sectionCourse.adviserId : null,
      decision: revision.decision,
      id: submissionId,
      returnReason: revision.returnReason ?? null,
      revision: revisionNumber,
      submittedAt,
      submittedById: student.user.id,
    });

    for (const kind of revision.evidence) {
      const documentId = newId();
      const fileName = `clearance-${fixture.key}-r${revisionNumber}-${kind}.pdf`;

      documents.push({
        declaredType: "application/pdf",
        detectedType: "application/pdf",
        fileName,
        id: documentId,
        ownerId: student.user.id,
        ownerType: "user",
        scanResult: "No threats found.",
        scanStatus: ScanStatus.ready,
        sizeBytes: 88_000,
        storageKey: `seed/clearances/${fixture.key}/${fileName}`,
        type: evidenceType[kind],
        uploadedById: student.user.id,
      });
      evidence.push({ documentId, kind, submissionId });
    }
  }

  return { documents, evidence, submissions };
};

const placementRowFor = (
  fixture: ClearanceFixture,
  student: StudentView,
  company: CompanyView | null,
  clearanceId: string,
  placementId: string,
  now: Date
) => {
  const { placement } = fixture;

  if (placement === undefined) {
    return null;
  }

  const completed = placement.status === "completed";

  return {
    adviserId: student.sectionCourse.adviserId,
    applicationId: null,
    clearanceId,
    companyId: company?.id ?? null,
    companyName: company?.fixture.name ?? fixture.outsideCompanyName ?? "",
    courseHours: null,
    endedAt: completed ? addDays(now, placement.endsOffset) : null,
    endedById: completed ? student.sectionCourse.adviserId : null,
    endedReason: completed ? (placement.endedReason ?? null) : null,
    endsAt: addDays(now, placement.endsOffset),
    id: placementId,
    profileId: student.profileId,
    programId: student.programId,
    sectionCourseCode: student.section.code,
    sectionCourseId: student.sectionCourse.id,
    startsAt: addDays(now, placement.startsOffset),
    status: placement.status,
    studentName: student.fixture.name,
    supervisorName: placement.supervisorName,
    termId: student.section.termId,
  };
};

const buildClearanceRows = (
  students: Map<string, StudentView>,
  applications: Map<string, ApplicationView>,
  companies: Map<string, CompanyView>,
  now: Date
) => {
  const documentRows: Prisma.DocumentCreateManyInput[] = [];
  const clearanceRows: Prisma.PlacementClearanceCreateManyInput[] = [];
  const submissionRows: Prisma.ClearanceSubmissionCreateManyInput[] = [];
  const evidenceRows: Prisma.ClearanceEvidenceCreateManyInput[] = [];
  const placements: PlacementMap = new Map();
  const placementRows: Prisma.PlacementCreateManyInput[] = [];

  for (const fixture of CLEARANCES) {
    const student = getOrThrow(students, fixture.studentKey);

    const application =
      fixture.applicationKey === undefined
        ? null
        : getOrThrow(applications, fixture.applicationKey);

    const company =
      fixture.companyKey === undefined
        ? null
        : getOrThrow(companies, fixture.companyKey);

    const clearanceId = newId();

    clearanceRows.push({
      adviserId: student.sectionCourse.adviserId,
      applicationId: application?.id ?? null,
      cancelledAt: null,
      companyId: company?.id ?? null,
      createdAt: addDays(now, -110),
      enrollmentId: student.enrollmentId,
      id: clearanceId,
      outsideCompanyAddress: fixture.outsideCompanyAddress ?? null,
      outsideCompanyName: fixture.outsideCompanyName ?? null,
      status: fixture.status,
      updatedAt: addDays(now, -60),
    });

    const revisions = revisionRowsFor(fixture, student, clearanceId, now);
    documentRows.push(...revisions.documents);
    submissionRows.push(...revisions.submissions);
    evidenceRows.push(...revisions.evidence);

    const placementId = newId();

    const placementRow = placementRowFor(
      fixture,
      student,
      company,
      clearanceId,
      placementId,
      now
    );

    if (placementRow === null) {
      continue;
    }

    placements.set(fixture.key, {
      clearanceId,
      company,
      id: placementId,
      student,
      supervisorName: placementRow.supervisorName,
    });
    placementRows.push(placementRow);
  }

  return {
    clearanceRows,
    documentRows,
    evidenceRows,
    placementRows,
    placements,
    submissionRows,
  };
};

export const seedPlacements = async (
  db: Database,
  applications: Map<string, ApplicationView>,
  companies: Map<string, CompanyView>,
  students: StudentView[],
  now: Date
) => {
  const studentMap = new Map(
    students.map((student) => [student.fixture.key, student])
  );

  const built = buildClearanceRows(studentMap, applications, companies, now);

  await db.placementClearance.createMany({ data: built.clearanceRows });
  await db.clearanceSubmission.createMany({ data: built.submissionRows });
  await db.document.createMany({ data: built.documentRows });
  await db.clearanceEvidence.createMany({ data: built.evidenceRows });
  await db.placement.createMany({ data: built.placementRows });

  const timeEntries = [...built.placements.values()].flatMap((placement) =>
    timeEntryRowsFor(placement, now)
  );

  await Promise.all(
    chunk(timeEntries, 250).map(
      async (batch) => await db.timeEntry.createMany({ data: batch })
    )
  );

  await seedReports(db, built.placements, now);
  await seedEvaluations(db, built.placements, now);
  await seedCompletions(db, built.placements, now);

  return built.placements;
};
