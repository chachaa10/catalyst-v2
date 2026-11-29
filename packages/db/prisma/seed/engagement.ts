import type { Database } from "../../src/index";
import type { Prisma } from "../generated/client";
import {
  ApplicationStatus,
  DocumentType,
  PostingStatus,
  ScanStatus,
} from "../generated/client";
import { APPLICATIONS, INTERVIEWS, OFFERS, POSTINGS } from "./fixtures";
import type {
  Academics,
  ApplicationView,
  CompanyView,
  PostingView,
  StudentView,
} from "./types";
import { addDays, getOrThrow, newId, numberedKey, slugify } from "./utils";

export interface Engagement {
  applications: Map<string, ApplicationView>;
  postings: Map<string, PostingView>;
}

interface DocumentInput {
  fileName: string;
  id: string;
  sizeBytes: number;
  storageKey: string;
  type: DocumentType;
}

const toDocumentRow = (
  student: StudentView,
  input: DocumentInput
): Prisma.DocumentCreateManyInput => ({
  declaredType: "application/pdf",
  detectedType: "application/pdf",
  fileName: input.fileName,
  id: input.id,
  ownerId: student.user.id,
  ownerType: "user",
  scanResult: "No threats found.",
  scanStatus: ScanStatus.ready,
  sizeBytes: input.sizeBytes,
  storageKey: input.storageKey,
  type: input.type,
  uploadedById: student.user.id,
});

const ensureResumeDocument = (
  student: StudentView,
  rows: Prisma.DocumentCreateManyInput[],
  cache: Map<string, string>
): string => {
  const existing = cache.get(student.user.id);

  if (existing !== undefined) {
    return existing;
  }

  const id = newId();
  cache.set(student.user.id, id);
  rows.push(
    toDocumentRow(student, {
      fileName: `resume-${student.fixture.key}.pdf`,
      id,
      sizeBytes: 96_000,
      storageKey: `seed/students/${student.fixture.key}/resume.pdf`,
      type: DocumentType.resume,
    })
  );
  return id;
};

export const seedEngagement = async (
  db: Database,
  academics: Academics,
  companies: Map<string, CompanyView>,
  students: StudentView[],
  now: Date
): Promise<Engagement> => {
  const studentByKey = new Map(
    students.map((student) => [student.fixture.key, student])
  );
  const postings = new Map<string, PostingView>();
  const postingRows: Prisma.PostingCreateManyInput[] = [];
  const slugCounts = new Map<string, number>();

  for (const fixture of POSTINGS) {
    const company = getOrThrow(companies, fixture.companyKey);
    const program = getOrThrow(academics.programs, fixture.programCode);
    const id = newId();
    const baseSlug = slugify(fixture.title);
    const slugPosition = (slugCounts.get(baseSlug) ?? 0) + 1;
    slugCounts.set(baseSlug, slugPosition);
    const filledSlots = APPLICATIONS.filter(
      (application) =>
        application.postingKey === fixture.key &&
        application.status === ApplicationStatus.accepted
    ).length;

    postings.set(fixture.key, {
      companyId: company.id,
      createdById: company.employer.id,
      fixture,
      id,
      programId: program.id,
    });
    postingRows.push({
      applicationDeadline: addDays(now, fixture.status === "closed" ? -30 : 10),
      closeReason:
        fixture.status === PostingStatus.closed ? "Placement filled." : null,
      closedAt:
        fixture.status === PostingStatus.closed ? addDays(now, -20) : null,
      companyId: company.id,
      conditions: fixture.conditions ?? null,
      createdById: company.employer.id,
      description: fixture.description,
      endsAt: addDays(now, fixture.status === "closed" ? -10 : 60),
      filledSlots,
      id,
      location: fixture.location,
      programId: program.id,
      publishedAt:
        fixture.status === PostingStatus.draft ? null : addDays(now, -50),
      slots: fixture.slots,
      slug: numberedKey(baseSlug, slugPosition),
      startsAt: addDays(now, fixture.status === "closed" ? -90 : -30),
      status: fixture.status,
      termId: academics.term.id,
      title: fixture.title,
      workMode: fixture.workMode,
    });
  }

  await db.posting.createMany({ data: postingRows });

  const applications = new Map<string, ApplicationView>();
  const applicationRows: Prisma.ApplicationCreateManyInput[] = [];
  const documentRows: Prisma.DocumentCreateManyInput[] = [];
  const resumeDocumentIdByStudent = new Map<string, string>();

  for (const fixture of APPLICATIONS) {
    const posting = getOrThrow(postings, fixture.postingKey);
    const student = getOrThrow(studentByKey, fixture.studentKey);
    const resumeDocumentId = ensureResumeDocument(
      student,
      documentRows,
      resumeDocumentIdByStudent
    );
    const id = newId();

    const coverLetterDocumentId = fixture.coverLetter ? newId() : undefined;

    if (coverLetterDocumentId) {
      documentRows.push(
        toDocumentRow(student, {
          fileName: `cover-${student.fixture.key}-${fixture.key}.pdf`,
          id: coverLetterDocumentId,
          sizeBytes: 72_000,
          storageKey: `seed/students/${student.fixture.key}/cover-${fixture.key}.pdf`,
          type: DocumentType.cover_letter,
        })
      );
    }

    applications.set(fixture.key, {
      coverLetterDocumentId,
      fixture,
      id,
      posting,
      resumeDocumentId,
      student,
    });
    applicationRows.push({
      consentAt: addDays(now, -fixture.submittedDaysAgo),
      coverLetterDocumentId: coverLetterDocumentId ?? null,
      decidedAt:
        fixture.decidedDaysAgo === undefined
          ? null
          : addDays(now, -fixture.decidedDaysAgo),
      id,
      postingId: posting.id,
      profileId: student.profileId,
      rejectionReason: fixture.rejectionReason ?? null,
      resumeDocumentId,
      status: fixture.status,
      submittedAt: addDays(now, -fixture.submittedDaysAgo),
      withdrawnAt:
        fixture.withdrawnDaysAgo === undefined
          ? null
          : addDays(now, -fixture.withdrawnDaysAgo),
    });
  }

  await db.document.createMany({ data: documentRows });
  await db.application.createMany({ data: applicationRows });

  const interviewRows: Prisma.InterviewCreateManyInput[] = INTERVIEWS.map(
    (fixture) => {
      const application = getOrThrow(applications, fixture.applicationKey);
      const company = getOrThrow(companies, fixture.companyKey);

      return {
        applicationId: application.id,
        createdById: company.employer.id,
        id: newId(),
        location: fixture.location,
        mode: fixture.mode,
        notes: fixture.notes,
        scheduledAt: addDays(now, fixture.offsetDays),
      };
    }
  );

  const offerRows: Prisma.OfferCreateManyInput[] = OFFERS.map((fixture) => {
    const application = getOrThrow(applications, fixture.applicationKey);
    const company = getOrThrow(companies, fixture.companyKey);

    return {
      applicationId: application.id,
      createdById: company.employer.id,
      extensionCount: 0,
      id: newId(),
      respondedAt:
        fixture.respondedDaysAgo === undefined
          ? null
          : addDays(now, -fixture.respondedDaysAgo),
      responseDeadline: addDays(now, fixture.responseDeadlineOffset),
      status: fixture.status,
      withdrawReason: null,
    };
  });

  await db.interview.createMany({ data: interviewRows });
  await db.offer.createMany({ data: offerRows });

  return { applications, postings };
};
