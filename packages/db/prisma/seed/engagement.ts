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
import { addDays, getOrThrow, newId } from "./utils";

export interface Engagement {
  applications: Map<string, ApplicationView>;
  postings: Map<string, PostingView>;
}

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

  for (const fixture of POSTINGS) {
    const company = getOrThrow(companies, fixture.companyKey);
    const program = getOrThrow(academics.programs, fixture.programCode);
    const id = newId();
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

  for (const fixture of APPLICATIONS) {
    const posting = getOrThrow(postings, fixture.postingKey);
    const student = getOrThrow(studentByKey, fixture.studentKey);
    const resumeDocumentId = newId();
    const id = newId();

    documentRows.push({
      fileName: `resume-${student.fixture.key}.pdf`,
      id: resumeDocumentId,
      mimeType: "application/pdf",
      ownerId: student.user.id,
      scanResult: "No threats found.",
      scanStatus: ScanStatus.clean,
      sizeBytes: 96_000,
      storageKey: `seed/students/${student.fixture.key}/resume.pdf`,
      type: DocumentType.resume,
      uploadedById: student.user.id,
    });

    const coverLetterDocumentId = fixture.coverLetter ? newId() : undefined;

    if (coverLetterDocumentId) {
      documentRows.push({
        fileName: `cover-${student.fixture.key}-${fixture.key}.pdf`,
        id: coverLetterDocumentId,
        mimeType: "application/pdf",
        ownerId: student.user.id,
        scanResult: "No threats found.",
        scanStatus: ScanStatus.clean,
        sizeBytes: 72_000,
        storageKey: `seed/students/${student.fixture.key}/cover-${fixture.key}.pdf`,
        type: DocumentType.cover_letter,
        uploadedById: student.user.id,
      });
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
