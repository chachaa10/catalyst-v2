import { createHash } from "node:crypto";

import type { Database } from "@db/index";

import type { Prisma } from "../generated/client";
import {
  DocumentType,
  NarrativeSubmissionStatus,
  ScanStatus,
  WarSubmissionStatus,
} from "../generated/client";
import type {
  RecruitmentRequestFixture,
  WarDraftFixture,
  WarWeekFixture,
} from "./ojt.fixture";
import {
  JOURNAL_ENTRIES,
  NARRATIVES,
  OJT_TEMPLATES,
  PROGRAM_TARGET_CHANGES,
  RECRUITMENT_REQUESTS,
  TERMS_PENDING_ACCEPTANCE,
  TERMS_VERSION,
  WAR_WEEKS,
} from "./ojt.fixture";
import type { PlacementMap } from "./placements";
import type {
  Academics,
  CompanyView,
  EmployerView,
  PlacementView,
  SeedPeople,
} from "./types";
import {
  addDays,
  getOrThrow,
  newId,
  shortKey,
  startOfUtcDay,
  startOfUtcWeek,
} from "./utils";

export interface OjtSeedInput {
  academics: Academics;
  companies: Map<string, CompanyView>;
  employers: EmployerView[];
  people: SeedPeople;
  placements: PlacementMap;
}

const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");

interface FileInput {
  fileName: string;
  ownerId: string;
  sizeBytes: number;
  storageKey: string;
  type: DocumentType;
  uploadedById: string;
}

const fileRow = (input: FileInput) => ({
  declaredType: "application/pdf",
  detectedType: "application/pdf",
  fileName: input.fileName,
  id: newId(),
  ownerId: input.ownerId,
  ownerType: "user",
  scanResult: "No threats found.",
  scanStatus: ScanStatus.ready,
  sizeBytes: input.sizeBytes,
  storageKey: input.storageKey,
  type: input.type,
  uploadedById: input.uploadedById,
});

const seedTerms = async (db: Database, people: SeedPeople, now: Date) => {
  await db.termsVersion.create({
    data: {
      body: TERMS_VERSION.body,
      effectiveAt: addDays(now, -TERMS_VERSION.effectiveDaysAgo),
      needsAcceptance: TERMS_VERSION.needsAcceptance,
      publishedAt: addDays(now, -TERMS_VERSION.publishedDaysAgo),
      version: TERMS_VERSION.version,
    },
  });

  const pending = new Set<string>(TERMS_PENDING_ACCEPTANCE);

  const accepted = [
    people.admin,
    ...people.advisers.map((entry) => entry.user),
    ...people.auditors.map((entry) => entry.user),
    ...people.employers.map((entry) => entry.user),
    ...people.students
      .filter((entry) => !pending.has(entry.fixture.key))
      .map((entry) => entry.user),
  ];

  await db.termsAcceptance.createMany({
    data: accepted.map((user) => ({
      acceptedAt: addDays(now, -20),
      userId: user.id,
      version: TERMS_VERSION.version,
    })),
  });
};

interface RecruitmentMaps {
  auditorByKey: Map<string, string>;
  employerByKey: Map<string, EmployerView>;
  membershipByKey: Map<string, string>;
}

const submitterOf = (
  fixture: RecruitmentRequestFixture,
  maps: RecruitmentMaps,
  company: CompanyView
) =>
  fixture.employerKey === undefined
    ? company.employer
    : getOrThrow(maps.employerByKey, fixture.employerKey).user;

const requestRowOf = (
  fixture: RecruitmentRequestFixture,
  maps: RecruitmentMaps,
  company: CompanyView,
  now: Date,
  requestId: string,
  lastSubmittedDaysAgo: number
) => {
  const auditorId =
    fixture.auditorKey === undefined
      ? null
      : getOrThrow(maps.auditorByKey, fixture.auditorKey);

  const membershipId =
    fixture.employerKey === undefined
      ? null
      : getOrThrow(maps.membershipByKey, fixture.employerKey);

  const createdAt = addDays(now, -(lastSubmittedDaysAgo + 2));

  return {
    auditorId,
    membershipId,
    row: {
      assignedAt:
        auditorId === null
          ? null
          : addDays(now, -(fixture.closedDaysAgo ?? lastSubmittedDaysAgo)),
      auditorId,
      closedAt:
        fixture.closedDaysAgo === undefined
          ? null
          : addDays(now, -fixture.closedDaysAgo),
      companyId: company.id,
      createdAt,
      code: shortKey("rr"),
      id: requestId,
      kind: fixture.kind,
      membershipId,
      updatedAt: createdAt,
    },
  };
};

const seedSubmissionRows = (
  fixture: RecruitmentRequestFixture,
  company: CompanyView,
  submitter: { id: string },
  auditorId: string | null,
  requestId: string,
  now: Date,
  documentRows: Prisma.DocumentCreateManyInput[],
  evidenceRows: Prisma.RecruitmentEvidenceCreateManyInput[],
  submissionRows: Prisma.RecruitmentSubmissionCreateManyInput[]
) => {
  for (const [index, submission] of fixture.submissions.entries()) {
    const revision = index + 1;
    const submissionId = newId();
    const submittedAt = addDays(now, -submission.submittedDaysAgo);

    const decided =
      submission.decidedDaysAgo === undefined
        ? null
        : addDays(now, -submission.decidedDaysAgo);

    if (decided !== null && auditorId === null) {
      throw new Error(
        `A decided recruitment submission needs an auditor: ${fixture.key}`
      );
    }

    submissionRows.push({
      companyName: company.fixture.name,
      decidedAt: decided,
      decidedById: decided === null ? null : auditorId,
      decisionItem: submission.decisionItem ?? null,
      decisionReason: submission.decisionReason ?? null,
      id: submissionId,
      registrationNumber: null,
      requestId,
      revision,
      status: submission.status,
      submittedAt,
      submittedById: submitter.id,
    });

    for (const type of submission.evidence) {
      const document = fileRow({
        fileName: `${fixture.key}-r${revision}-${type}.pdf`,
        ownerId: submitter.id,
        sizeBytes: 74_000,
        storageKey: `seed/recruitment/${fixture.key}/r${revision}-${type}.pdf`,
        type,
        uploadedById: submitter.id,
      });

      documentRows.push(document);
      evidenceRows.push({
        documentId: document.id,
        submissionId,
      });
    }
  }
};

const seedRecruitment = async (
  db: Database,
  companies: Map<string, CompanyView>,
  employers: EmployerView[],
  people: SeedPeople,
  now: Date
) => {
  const auditorByKey = new Map(
    people.auditors.map((auditor) => [auditor.fixture.key, auditor.user.id])
  );

  const membershipByKey = new Map(
    employers.map((employer) => [employer.fixture.key, employer.membershipId])
  );

  const employerByKey = new Map(
    employers.map((employer) => [employer.fixture.key, employer])
  );

  const requestRows: Prisma.RecruitmentReviewRequestCreateManyInput[] = [];
  const submissionRows: Prisma.RecruitmentSubmissionCreateManyInput[] = [];
  const evidenceRows: Prisma.RecruitmentEvidenceCreateManyInput[] = [];
  const documentRows: Prisma.DocumentCreateManyInput[] = [];
  const conflictRows: Prisma.RecruitmentReviewConflictCreateManyInput[] = [];

  const maps: RecruitmentMaps = {
    auditorByKey,
    employerByKey,
    membershipByKey,
  };

  for (const fixture of RECRUITMENT_REQUESTS) {
    const company = getOrThrow(companies, fixture.companyKey);
    const requestId = newId();

    const lastSubmittedDaysAgo = Math.max(
      ...fixture.submissions.map((submission) => submission.submittedDaysAgo)
    );

    const request = requestRowOf(
      fixture,
      maps,
      company,
      now,
      requestId,
      lastSubmittedDaysAgo
    );

    requestRows.push(request.row);

    const submitter = submitterOf(fixture, maps, company);

    seedSubmissionRows(
      fixture,
      company,
      submitter,
      request.auditorId,
      requestId,
      now,
      documentRows,
      evidenceRows,
      submissionRows
    );

    if (fixture.conflictAuditorKey !== undefined) {
      conflictRows.push({
        auditorId: getOrThrow(auditorByKey, fixture.conflictAuditorKey),
        declaredAt: addDays(now, -2),
        requestId,
      });
    }
  }

  await db.recruitmentReviewRequest.createMany({ data: requestRows });
  await db.document.createMany({ data: documentRows });
  await db.recruitmentSubmission.createMany({ data: submissionRows });
  await db.recruitmentEvidence.createMany({ data: evidenceRows });
  await db.recruitmentReviewConflict.createMany({ data: conflictRows });
};

const seedTemplates = async (db: Database, academics: Academics, now: Date) => {
  const documentRows: Prisma.DocumentCreateManyInput[] = [];
  const templateRows: Prisma.OjtTemplateCreateManyInput[] = [];

  for (const [sectionCourseKey, sectionCourse] of academics.sectionCourses) {
    const sectionKey = sectionCourseKey.replaceAll(":", "-");
    const { adviserId } = sectionCourse;

    for (const fixture of OJT_TEMPLATES) {
      const document = fileRow({
        fileName: `ojt-${sectionKey}-${fixture.kind}-v${fixture.version}.pdf`,
        ownerId: adviserId,
        sizeBytes: 120_000,
        storageKey: `seed/templates/${sectionKey}/${fixture.kind}-v${fixture.version}.pdf`,
        type: DocumentType.ojt_template,
        uploadedById: adviserId,
      });

      documentRows.push(document);
      templateRows.push({
        documentId: document.id,
        id: newId(),
        instructions: fixture.instructions,
        kind: fixture.kind,
        publishedAt: addDays(now, -fixture.publishedDaysAgo),
        publishedById: adviserId,
        retiredAt:
          fixture.retiredDaysAgo === undefined
            ? null
            : addDays(now, -fixture.retiredDaysAgo),
        sectionCourseId: sectionCourse.id,
        version: fixture.version,
      });
    }
  }

  await db.document.createMany({ data: documentRows });
  await db.ojtTemplate.createMany({ data: templateRows });
};

const seedJournals = async (
  db: Database,
  placements: PlacementMap,
  now: Date
) => {
  await db.journalEntry.createMany({
    data: JOURNAL_ENTRIES.map((fixture) => ({
      body: fixture.body,
      createdAt: startOfUtcDay(addDays(now, fixture.entryOffset)),
      entryDate: startOfUtcDay(addDays(now, fixture.entryOffset)),
      id: newId(),
      placementId: getOrThrow(placements, fixture.placementKey).id,
      updatedAt: startOfUtcDay(addDays(now, fixture.entryOffset)),
    })),
  });
};

const seedWarDraft = (
  draft: WarDraftFixture,
  reportId: string,
  weekStart: Date,
  draftRows: Prisma.WarDraftCreateManyInput[],
  dayRows: Prisma.WarDraftDayCreateManyInput[],
  rangeRows: Prisma.WarDraftTimeRangeCreateManyInput[]
) => {
  draftRows.push({
    createdAt: weekStart,
    department: draft.department,
    reportId,
    supervisorContact: draft.supervisorContact,
    supervisorName: draft.supervisorName,
    updatedAt: weekStart,
  });

  for (const day of draft.days) {
    const dayId = newId();
    const workDate = addDays(weekStart, day.dayIndex);

    dayRows.push({
      accomplishments: day.accomplishments,
      draftId: reportId,
      id: dayId,
      netMinutes: day.netMinutes,
      workDate,
    });

    for (const range of day.timeRanges) {
      rangeRows.push({
        dayId,
        endMinute: range.endMinute,
        id: newId(),
        startMinute: range.startMinute,
      });
    }
  }
};

const seedWarRevisions = (
  fixture: WarWeekFixture,
  placement: PlacementView,
  reportId: string,
  weekEnd: Date,
  documentRows: Prisma.DocumentCreateManyInput[],
  submissionRows: Prisma.WarSubmissionCreateManyInput[]
) => {
  for (const [index, revision] of fixture.revisions.entries()) {
    const document = fileRow({
      fileName: `war-${fixture.key}-r${index + 1}.pdf`,
      ownerId: placement.student.user.id,
      sizeBytes: 96_000,
      storageKey: `seed/wars/${fixture.key}/r${index + 1}.pdf`,
      type: DocumentType.weekly_report,
      uploadedById: placement.student.user.id,
    });

    const submittedAt = addDays(weekEnd, revision.submittedDaysAfterWeekEnd);

    const decided =
      revision.status === WarSubmissionStatus.in_review
        ? null
        : addDays(submittedAt, revision.decidedDaysAfter ?? 1);

    documentRows.push(document);
    submissionRows.push({
      contentSha256: digest(revision.contentSeed),
      decidedAt: decided,
      decidedById:
        decided === null ? null : placement.student.sectionCourse.adviserId,
      documentId: document.id,
      id: newId(),
      placementId: placement.id,
      recordedMinutes: revision.recordedMinutes ?? null,
      reportId,
      returnReason: revision.returnReason ?? null,
      revision: index + 1,
      status: revision.status,
      submittedAt,
      submittedById: placement.student.user.id,
    });
  }
};

const seedWars = async (db: Database, placements: PlacementMap, now: Date) => {
  const reportRows: Prisma.WeeklyAccomplishmentReportCreateManyInput[] = [];
  const draftRows: Prisma.WarDraftCreateManyInput[] = [];
  const dayRows: Prisma.WarDraftDayCreateManyInput[] = [];
  const rangeRows: Prisma.WarDraftTimeRangeCreateManyInput[] = [];
  const documentRows: Prisma.DocumentCreateManyInput[] = [];
  const submissionRows: Prisma.WarSubmissionCreateManyInput[] = [];

  for (const fixture of WAR_WEEKS) {
    const placement = getOrThrow(placements, fixture.placementKey);
    const reportId = newId();
    const weekStart = startOfUtcWeek(addDays(now, fixture.weekOffset * 7));
    const weekEnd = addDays(weekStart, 6);

    reportRows.push({
      createdAt: weekStart,
      id: reportId,
      placementId: placement.id,
      updatedAt: weekStart,
      weekEnd,
      weekNumber: fixture.weekNumber,
      weekStart,
    });

    if (fixture.draft !== undefined) {
      seedWarDraft(
        fixture.draft,
        reportId,
        weekStart,
        draftRows,
        dayRows,
        rangeRows
      );
    }

    seedWarRevisions(
      fixture,
      placement,
      reportId,
      weekEnd,
      documentRows,
      submissionRows
    );
  }

  await db.weeklyAccomplishmentReport.createMany({ data: reportRows });
  await db.warDraft.createMany({ data: draftRows });
  await db.warDraftDay.createMany({ data: dayRows });
  await db.warDraftTimeRange.createMany({ data: rangeRows });
  await db.document.createMany({ data: documentRows });
  await db.warSubmission.createMany({ data: submissionRows });
};

const seedNarratives = async (
  db: Database,
  placements: PlacementMap,
  now: Date
) => {
  const documentRows: Prisma.DocumentCreateManyInput[] = [];
  const submissionRows: Prisma.NarrativeSubmissionCreateManyInput[] = [];

  for (const fixture of NARRATIVES) {
    const placement = getOrThrow(placements, fixture.placementKey);

    for (const [index, revision] of fixture.revisions.entries()) {
      const document = fileRow({
        fileName: `narrative-${fixture.key}-r${index + 1}.pdf`,
        ownerId: placement.student.user.id,
        sizeBytes: 240_000,
        storageKey: `seed/narratives/${fixture.key}/r${index + 1}.pdf`,
        type: DocumentType.narrative_report,
        uploadedById: placement.student.user.id,
      });

      const submittedAt = addDays(now, -revision.submittedDaysAgo);

      const decided =
        revision.status === NarrativeSubmissionStatus.in_review
          ? null
          : addDays(submittedAt, revision.decidedDaysAfter ?? 1);

      documentRows.push(document);
      submissionRows.push({
        decidedAt: decided,
        decidedById:
          decided === null ? null : placement.student.sectionCourse.adviserId,
        documentId: document.id,
        id: newId(),
        placementId: placement.id,
        recordedMinutes: revision.recordedMinutes ?? null,
        returnReason: revision.returnReason ?? null,
        revision: index + 1,
        status: revision.status,
        submittedAt,
        submittedById: placement.student.user.id,
        targetMinutes: revision.targetMinutes ?? null,
      });
    }
  }

  await db.document.createMany({ data: documentRows });
  await db.narrativeSubmission.createMany({ data: submissionRows });
};

const seedTargetAudit = async (
  db: Database,
  academics: Academics,
  people: SeedPeople,
  now: Date
) => {
  const adviserByKey = new Map(
    people.advisers.map((adviser) => [adviser.fixture.key, adviser.user.id])
  );

  await db.auditEvent.createMany({
    data: PROGRAM_TARGET_CHANGES.map((fixture) => ({
      action: "program.target_changed",
      actorId: getOrThrow(adviserByKey, fixture.adviserKey),
      actorRole: "ADVISER",
      createdAt: addDays(now, -fixture.recordedDaysAgo),
      id: newId(),
      metadata: {
        newTargetMinutes: fixture.newTargetMinutes,
        oldTargetMinutes: fixture.oldTargetMinutes,
      },
      outcome: "success",
      reason: "School confirmed the BSIS hours target.",
      targetId: getOrThrow(academics.programs, fixture.programCode).id,
      targetType: "program",
    })),
  });
};

export const seedOjt = async (db: Database, input: OjtSeedInput, now: Date) => {
  await seedTerms(db, input.people, now);
  await seedRecruitment(
    db,
    input.companies,
    input.employers,
    input.people,
    now
  );
  await seedTemplates(db, input.academics, now);
  await seedJournals(db, input.placements, now);
  await seedWars(db, input.placements, now);
  await seedNarratives(db, input.placements, now);
  await seedTargetAudit(db, input.academics, input.people, now);
};
