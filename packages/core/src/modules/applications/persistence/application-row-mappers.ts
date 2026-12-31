import type {
  ApplicationStatus as DbApplicationStatus,
  OfferStatus as DbOfferStatus,
} from "@catalyst-v2/db/enums";
import type {
  ApplicationAttemptSummary,
  ApplicationDetail,
  ApplicationRow,
  EmployerApplicationApplicant,
  EmployerApplicationDocument,
  OfferBranchLocation,
  OfferHistoryItem,
  OfferRow,
  OfferTermsSnapshot,
  OfferTargetWarning,
  StudentApplicationDetail,
  StudentApplicationDraft,
  StudentApplicationEvent,
  StudentApplicationListItem,
  StudentApplyBlockerCode,
  StudentApplyContext,
  StudentApplicationRequirement,
  StudentApplicationTerms,
  StudentDocumentBlocker,
  StudentDocumentLibrary,
  StudentInterviewSummary,
  StudentOfferDetail,
  StudentOfferRow,
  StudentPlacementConfirmation,
  StudentReapplyState,
  StudentSubmittedDocument,
  InterviewRoundWarnings,
} from "@core/modules/applications/domain/application";
import { applicationChecklistFor } from "@core/modules/applications/domain/application-checklist";
import {
  consentText,
  employerAccessRevoked,
  sharingAcknowledgmentText,
} from "@core/modules/applications/domain/application-policy";
import type {
  ApplicationOutcome,
  ApplicationStatus,
} from "@core/modules/applications/domain/application-policy";
import {
  canWithdrawApplicationStatus,
  eligibilityProblemReasonsFor,
  nextActorFor,
} from "@core/modules/applications/domain/application-rules";
import {
  postingIntakeLastDay,
  branchCutoff,
  postingIntakeProblem,
} from "@core/modules/internships/internships.public";
import { decodeRowResult } from "@core/shared/persistence-row";
import { Option, Predicate, Result, Schema } from "effect";

import type { ApplicationRecord } from "./application-fragment";
import {
  applicationDocumentsSnapshotSchema,
  applicationRecordSchema,
  applicationTermsSnapshotSchema,
  auditWithActorSchema,
  enrollmentRecordSchema,
  offerRowSourceSchema,
  placementSummarySchema,
  studentApplicationRecordSchema,
  studentOfferRecordSchema,
  studentPostingRecordSchema,
} from "./application-row-schemas";
import {
  dateOnly,
  metadataOf,
  nestedRecord,
  numberField,
  stringField,
} from "./application-values";
import {
  legacyOfferTermsSnapshotFor,
  offerLetterForLegacy,
  parseOfferLetter,
  parseOfferTerms,
} from "./offer-snapshots";
import type {
  EnrollmentRecord,
  StudentApplicationRecord,
  StudentOfferRecord,
  StudentPostingRecord,
} from "./student-shared";

export type DecodedApplicationRecord = Schema.Schema.Type<
  typeof applicationRecordSchema
>;

export type ApplicationRecordInput =
  | ApplicationRecord
  | DecodedApplicationRecord;

const dateValueOf = (value: Date | string) =>
  value instanceof Date ? value : new Date(value);

const nullableMap = <T, U>(value: T | null, map: (item: T) => U) =>
  value === null ? null : map(value);

const applicationRecordForDecode = (record: ApplicationRecordInput) => ({
  ...record,
  branch: nullableMap(record.branch, (branch) => ({
    ...branch,
    location: nullableMap(branch.location, (location) => ({
      address: location.address,
    })),
  })),
  endorsementFile: nullableMap(record.endorsementFile, (file) => ({
    ...file,
    slug: String(file.slug),
  })),
  enrollment: nullableMap(record.enrollment, (enrollment) => ({
    ...enrollment,
    program: nullableMap(enrollment.program, (program) => ({
      ...program,
      abbreviation: String(program.abbreviation),
      name: String(program.name),
      slug: String(program.slug),
    })),
    section: nullableMap(enrollment.section, (section) => ({
      generatedName: String(section.generatedName),
    })),
  })),
  offers: record.offers.map((offer) => ({
    ...offer,
    slug: String(offer.slug),
  })),
  posting: nullableMap(record.posting, (posting) => ({
    ...posting,
    branches: posting.branches.map((branch) => ({
      ...branch,
      closeReason: nullableMap(branch.closeReason, String),
      location: nullableMap(branch.location, (location) => ({
        address: location.address,
      })),
    })),
    company: nullableMap(posting.company, (company) => ({
      ...company,
      registeredName: String(company.registeredName),
    })),
    deadline: dateValueOf(posting.deadline),
    positionTitle: String(posting.positionTitle),
    postingPrograms: posting.postingPrograms.map((item) => ({
      ...item,
      program: nullableMap(item.program, (program) => ({
        ...program,
        abbreviation: String(program.abbreviation),
        name: String(program.name),
        slug: String(program.slug),
      })),
    })),
    postingSkills: posting.postingSkills.map((item) => ({
      ...item,
      skill: nullableMap(item.skill, (skill) => ({
        ...skill,
        name: String(skill.name),
        slug: String(skill.slug),
      })),
    })),
    slug: String(posting.slug),
    takedownStatus: nullableMap(posting.takedownStatus, String),
  })),
  resumeFile: nullableMap(record.resumeFile, (file) => ({
    ...file,
    originalFilename: String(file.originalFilename),
    slug: String(file.slug),
  })),
  slug: String(record.slug),
  student: nullableMap(record.student, (student) => ({
    ...student,
    email: String(student.email),
    name: String(student.name),
    phoneNumber: nullableMap(student.phoneNumber, String),
    studentProfile: nullableMap(student.studentProfile, (profile) => ({
      studentId: String(profile.studentId),
    })),
    studentSkills: student.studentSkills.map((item) => ({
      ...item,
      skill: nullableMap(item.skill, (skill) => ({
        ...skill,
        name: String(skill.name),
        slug: String(skill.slug),
      })),
    })),
  })),
});

export const applicationStatusToDomain = (status: DbApplicationStatus) => {
  if (status === "under_review") {
    return "under_review";
  }

  if (status === "shortlisted") {
    return "shortlisted";
  }

  if (status === "offered") {
    return "offered";
  }

  if (status === "offer_accepted") {
    return "accepted";
  }

  if (status === "offer_declined") {
    return "shortlisted";
  }

  if (status === "rejected") {
    return "rejected";
  }

  if (status === "withdrawn" || status === "closed") {
    return "withdrawn";
  }

  if (status === "expired") {
    return "shortlisted";
  }

  return "submitted";
};

const databaseStatusesByApplicationStatus: Record<
  ApplicationStatus,
  DbApplicationStatus[]
> = {
  accepted: ["offer_accepted"],
  expired: ["expired"],
  interview: [],
  offered: ["offered"],
  rejected: ["rejected"],
  shortlisted: ["shortlisted", "offer_declined", "expired"],
  submitted: ["submitted"],
  under_review: ["under_review"],
  withdrawn: ["withdrawn", "closed"],
};

export const applicationStatusesToDatabase = (status: ApplicationStatus) =>
  databaseStatusesByApplicationStatus[status];

export const offerStatusToDomain = (status: DbOfferStatus) => {
  if (status === "accepted") {
    return "accepted";
  }

  if (status === "declined") {
    return "declined";
  }

  if (status === "expired") {
    return "expired";
  }

  if (status === "withdrawn") {
    return "withdrawn";
  }

  return "open";
};

export const applicationOutcomeOf = (status: DbApplicationStatus) =>
  status satisfies ApplicationOutcome;

export const attemptSummaryFor = (
  record: {
    appliedAt: Date;
    decidedAt: Date | null;
    rejectionReason: string | null;
    slug: string;
    status: DbApplicationStatus;
    withdrawalReason: string | null;
  },
  attemptNumber: number
) =>
  ({
    applicationId: record.slug,
    attemptNumber,
    decidedAt: record.decidedAt?.toISOString() ?? null,
    outcome: applicationOutcomeOf(record.status),
    rejectionReason: record.rejectionReason,
    submittedAt: record.appliedAt.toISOString(),
    withdrawalReason: record.withdrawalReason,
  }) satisfies ApplicationAttemptSummary;

const programCodeFor = (record: DecodedApplicationRecord) => {
  const first = record.posting.postingPrograms[0]?.program.abbreviation;

  if (first !== undefined && first.length > 0) {
    return first;
  }

  return record.enrollment?.program.abbreviation ?? "";
};

const programNameFor = (record: DecodedApplicationRecord) =>
  record.enrollment?.program.name ??
  record.posting.postingPrograms[0]?.program.name ??
  "";

const normalizedSkill = (value: string) => value.trim().toLowerCase();

const employerApplicantFor = (record: DecodedApplicationRecord) => {
  const revoked = employerAccessRevoked(applicationOutcomeOf(record.status));

  const skills = revoked
    ? []
    : record.student.studentSkills
        .filter((row) => row.skill.archivedAt === null)
        .map((row) => row.skill.name)
        .toSorted((left, right) => left.localeCompare(right));

  const skillSet = new Set(skills.map(normalizedSkill));
  const { postingSkills } = record.posting;

  const matched = (type: "preferred" | "required") =>
    postingSkills
      .filter((row) => row.skillType === type)
      .map((row) => row.skill.name)
      .filter((name) => skillSet.has(normalizedSkill(name)));

  return {
    email: revoked ? null : record.student.email,
    fullName: record.student.name,
    matchedPreferredSkills: matched("preferred"),
    matchedRequiredSkills: matched("required"),
    phone: revoked ? null : record.student.phoneNumber,
    programCode: programCodeFor(record),
    programName: programNameFor(record),
    requiredHours: record.enrollment?.program.requiredHoursDefault ?? null,
    sectionName: record.enrollment?.section?.generatedName ?? null,
    skills,
    yearLevel: record.enrollment?.yearLevel ?? 0,
  } satisfies EmployerApplicationApplicant;
};

const employerDocumentsFor = (record: DecodedApplicationRecord) => {
  if (employerAccessRevoked(applicationOutcomeOf(record.status))) {
    return [] satisfies EmployerApplicationDocument[];
  }

  return snapshotEntriesOf(record.documentsSnapshot).map(
    (entry) =>
      ({
        downloadHref: `/company-representative/applications/${record.slug}/documents/${entry.documentId}`,
        fileName: entry.fileName,
        id: entry.documentId,
        kind: entry.kind,
        label: entry.label,
        uploadedAt: entry.uploadedAt,
      }) satisfies EmployerApplicationDocument
  );
};

const nextStepFor = (record: DecodedApplicationRecord) => {
  const offer = record.offers.find((item) => item.status === "pending");

  if (offer === undefined) {
    return { at: null, note: null };
  }

  return {
    at: offer.expiresAt?.toISOString() ?? null,
    note: "Answer the offer",
  };
};

export const termsSnapshotOf = (value: Schema.Json | undefined | null) =>
  Option.getOrNull(
    Schema.decodeUnknownOption(applicationTermsSnapshotSchema)(value)
  ) satisfies StudentApplicationTerms | null;

const snapshotEntriesOf = (value: Schema.Json | undefined | null) =>
  Option.getOrNull(
    Schema.decodeUnknownOption(applicationDocumentsSnapshotSchema)(value)
  )?.entries ?? [];

export const submittedDocumentsFromSnapshot = (
  value: Schema.Json | undefined | null,
  applicationSlug: string
) =>
  snapshotEntriesOf(value).map(
    (entry) =>
      ({
        downloadHref: `/student/applications/${applicationSlug}/documents/${entry.documentId}`,
        fileName: entry.fileName,
        id: entry.documentId,
        kind: entry.kind,
        label: entry.label,
        requirementKey: entry.requirementKey,
        uploadedAt: entry.uploadedAt,
      }) satisfies StudentSubmittedDocument
  );

export const snapshotDocumentIds = (value: Schema.Json | undefined | null) =>
  new Set(snapshotEntriesOf(value).map((entry) => entry.documentId));

const rowFromRecord = (
  record: DecodedApplicationRecord,
  attemptNumber: number
) => {
  const [offer] = record.offers;
  const nextStep = nextStepFor(record);
  const terms = termsSnapshotOf(record.termsSnapshot);

  return {
    applicationId: record.slug,
    attemptNumber,
    branchName: terms?.branchName ?? record.branch?.location.address ?? null,
    companyName: terms?.companyName ?? record.posting.company.registeredName,
    nextStepAt: nextStep.at,
    nextStepNote: nextStep.note,
    offerDeadline: offer?.expiresAt?.toISOString() ?? null,
    offerStatus: offer === undefined ? null : offerStatusToDomain(offer.status),
    outcome: applicationOutcomeOf(record.status),
    postingId: record.posting.slug,
    postingTitle: terms?.title ?? record.posting.positionTitle,
    programCode: programCodeFor(record),
    readAt: record.readAt?.toISOString() ?? null,
    recordVersion: record.recordVersion,
    status: applicationStatusToDomain(record.status),
    studentName: record.student.name,
    submittedAt: record.appliedAt.toISOString(),
    withdrawalReason: record.withdrawalReason,
    yearLevel: record.enrollment?.yearLevel ?? 0,
  } satisfies ApplicationRow;
};

export const decodeApplicationRecordResult = (record: ApplicationRecordInput) =>
  decodeRowResult(applicationRecordSchema, applicationRecordForDecode(record));

export const toRow = (
  recordInput: ApplicationRecordInput,
  context?: { attemptNumber?: number | undefined }
) =>
  Result.map(decodeApplicationRecordResult(recordInput), (record) =>
    rowFromRecord(record, context?.attemptNumber ?? 1)
  );

const branchNameOf = (
  terms: StudentApplicationTerms | null,
  record: Pick<DecodedApplicationRecord, "branch">
) => terms?.branchName ?? record.branch?.location.address ?? null;

const endorsementDocumentIdOf = (input: {
  record: Pick<DecodedApplicationRecord, "endorsementFile">;
  revoked: boolean;
  submittedDocuments: readonly StudentSubmittedDocument[];
}) =>
  input.revoked
    ? null
    : (input.submittedDocuments.find(
        (document) => document.kind === "endorsement_letter"
      )?.id ??
      input.record.endorsementFile?.slug ??
      null);

const resumeDocumentIdOf = (
  record: Pick<DecodedApplicationRecord, "resumeFile">,
  revoked: boolean
) => (revoked ? "" : (record.resumeFile?.slug ?? ""));

const interviewsListOf = (
  interviews: readonly StudentInterviewSummary[] | undefined,
  interview: StudentInterviewSummary | null
) => {
  if (interviews !== undefined) {
    return [...interviews];
  }

  return interview === null ? [] : [interview];
};

const detailOfferFieldsFor = (
  offer: { slug: string } | undefined,
  context:
    | {
        attemptNumber?: number | undefined;
        interview?: StudentInterviewSummary | null | undefined;
        interviews?: readonly StudentInterviewSummary[] | undefined;
        interviewWarnings?: InterviewRoundWarnings | null | undefined;
        previousAttempts?: readonly ApplicationAttemptSummary[] | undefined;
        timeline?: readonly StudentApplicationEvent[] | undefined;
      }
    | undefined
) => ({
  interview: context?.interview ?? null,
  interviews: context?.interviews === undefined ? [] : [...context.interviews],
  interviewWarnings: context?.interviewWarnings ?? null,
  offerId: offer?.slug ?? null,
  previousAttempts:
    context?.previousAttempts === undefined
      ? []
      : [...context.previousAttempts],
  timeline: context?.timeline === undefined ? [] : [...context.timeline],
});

export const toDetail = (
  recordInput: ApplicationRecordInput,
  context?: {
    attemptNumber?: number | undefined;
    interview?: ApplicationDetail["interview"];
    interviews?: ApplicationDetail["interviews"];
    interviewWarnings?: ApplicationDetail["interviewWarnings"];
    previousAttempts?: readonly ApplicationAttemptSummary[] | undefined;
    timeline?: readonly StudentApplicationEvent[] | undefined;
  }
) =>
  Result.flatMap(decodeApplicationRecordResult(recordInput), (record) => {
    const [offer] = record.offers;
    const terms = termsSnapshotOf(record.termsSnapshot);

    const revoked = employerAccessRevoked(applicationOutcomeOf(record.status));

    const submittedDocuments = revoked
      ? []
      : submittedDocumentsFromSnapshot(record.documentsSnapshot, record.slug);

    return Result.map(
      Result.succeed(rowFromRecord(record, context?.attemptNumber ?? 1)),
      (row) =>
        ({
          ...row,
          accessRevoked: revoked,
          applicant: employerApplicantFor(record),
          branchName: branchNameOf(terms, record),
          consentAt: record.appliedAt.toISOString(),
          coverNote: revoked ? null : record.coverNote,
          documents: employerDocumentsFor(record),
          endorsementDocumentId: endorsementDocumentIdOf({
            record,
            revoked,
            submittedDocuments,
          }),
          ...detailOfferFieldsFor(offer, context),
          rejectionReason: record.rejectionReason,
          resumeDocumentId: resumeDocumentIdOf(record, revoked),
          submittedDocuments,
          submittedTerms: terms,
        }) satisfies ApplicationDetail
    );
  });

interface OfferRowSource {
  applicationSlug: string;
  createdAt: Date;
  expiresAt: Date | null;
  previousOfferId: string | null;
  slug: string;
  status: DbOfferStatus;
  targetWarning: OfferTargetWarning | null;
  versionNo: number;
}

export const toOffer = (offerInput: OfferRowSource) =>
  Result.map(
    decodeRowResult(offerRowSourceSchema, offerInput),
    (offer) =>
      ({
        applicationId: offer.applicationSlug,
        id: offer.slug,
        previousOfferId: offer.previousOfferId,
        responseDeadline: (offer.expiresAt ?? offer.createdAt).toISOString(),
        status: offerStatusToDomain(offer.status),
        targetWarning: offer.targetWarning,
        versionNo: offer.versionNo,
      }) satisfies OfferRow
  );

export interface AuditWithActor {
  action: string;
  actor: { name: string } | null;
  actorId: bigint | null;
  actorRole: string | null;
  createdAt: Date;
  entitySlug: string | null;
  id: bigint;
  newValues: Schema.JsonObject | null;
  reason: string | null;
}

const compareAuditOrder = (left: AuditWithActor, right: AuditWithActor) => {
  const time = left.createdAt.getTime() - right.createdAt.getTime();

  if (time !== 0) {
    return time;
  }

  if (left.id < right.id) {
    return -1;
  }

  return left.id > right.id ? 1 : 0;
};

const interviewRowsFor = (rows: AuditWithActor[]) =>
  rows
    .filter((row) =>
      [
        "application.interview",
        "application.interview_cancel",
        "application.interview_confirm",
        "application.interview_reschedule_request",
      ].includes(row.action)
    )
    .toSorted(compareAuditOrder);

export const buildInterviewSummary = (rowInputs: AuditWithActor[]) =>
  Result.map(
    Result.all(
      rowInputs.map((row) => decodeRowResult(auditWithActorSchema, row))
    ),
    (rows) => {
      const ordered = interviewRowsFor(rows);
      let latestInterviewIndex = -1;

      for (let index = 0; index < ordered.length; index += 1) {
        if (ordered[index]?.action === "application.interview") {
          latestInterviewIndex = index;
        }
      }

      if (latestInterviewIndex < 0) {
        return null;
      }

      const interviewRow = ordered[latestInterviewIndex];

      if (interviewRow === undefined) {
        return null;
      }

      const metadata = metadataOf(interviewRow.newValues);
      const scheduledAt = stringField(metadata, "scheduledAt");

      if (scheduledAt === null) {
        return null;
      }

      const later = ordered.slice(latestInterviewIndex + 1);

      const confirmRow = later.find(
        (row) => row.action === "application.interview_confirm"
      );

      const rescheduleRows = later.filter(
        (row) => row.action === "application.interview_reschedule_request"
      );

      const latestReschedule = rescheduleRows.at(-1);

      const cancelRow = later.find(
        (row) => row.action === "application.interview_cancel"
      );

      return {
        cancelled: cancelRow !== undefined,
        cancelledAt: cancelRow?.createdAt.toISOString() ?? null,
        confirmed: confirmRow !== undefined,
        confirmedAt: confirmRow?.createdAt.toISOString() ?? null,
        mode: stringField(metadata, "mode") ?? "onsite",
        notes: stringField(metadata, "notes"),
        pendingReschedule:
          latestReschedule !== undefined &&
          (confirmRow === undefined ||
            latestReschedule.id > confirmRow.id ||
            later.indexOf(latestReschedule) > later.indexOf(confirmRow)),
        rescheduleRequests: rescheduleRows.map((row) => {
          const rowMeta = metadataOf(row.newValues);

          return {
            reason: row.reason ?? stringField(rowMeta, "reason"),
            requestedAt: row.createdAt.toISOString(),
          };
        }),
        scheduledAt,
      } satisfies StudentInterviewSummary;
    }
  );

export const allowanceContextFor = (posting: {
  description: string;
  qualifications: string | null;
  responsibilities: string | null;
  schedule: string | null;
}) =>
  [
    posting.description,
    posting.responsibilities ?? "",
    posting.qualifications ?? "",
    posting.schedule ?? "",
  ]
    .filter((part) => part.trim().length > 0)
    .join(" ");

const studentProgramCode = (record: StudentApplicationRecord) =>
  record.enrollment?.program.abbreviation ??
  record.posting.postingPrograms[0]?.program.abbreviation ??
  "";

const studentProgramName = (record: StudentApplicationRecord) =>
  record.enrollment?.program.name ??
  record.posting.postingPrograms[0]?.program.name ??
  "";

const interviewActiveFor = (
  status: StudentApplicationRecord["status"],
  interview: StudentInterviewSummary | null
) =>
  interview !== null &&
  interview.cancelled !== true &&
  ["submitted", "under_review", "shortlisted", "offered"].includes(status);

const listNextStepFor = (input: {
  hasPendingOffer: boolean;
  interviewActive: boolean;
  interviewScheduledAt: string | null;
  pendingOfferDeadline: string | null;
}) => {
  const at =
    input.pendingOfferDeadline ??
    (input.interviewActive ? input.interviewScheduledAt : null);

  if (input.hasPendingOffer) {
    return { at, note: "Answer the offer" };
  }

  if (input.interviewActive) {
    return { at, note: "Interview scheduled" };
  }

  return { at, note: null };
};

const studentListIdentityFor = (record: StudentApplicationRecord) => {
  const terms = termsSnapshotOf(record.termsSnapshot);

  const branchName =
    terms?.branchName ?? record.branch?.location.address ?? null;

  return {
    branchName,
    companyName: terms?.companyName ?? record.posting.company.registeredName,
    location: branchName ?? terms?.location ?? record.posting.location,
    postingTitle: terms?.title ?? record.posting.positionTitle,
  };
};

const studentListOfferFor = (record: StudentApplicationRecord) => {
  const pendingOffer = record.offers.find(
    (offer) => offer.status === "pending"
  );

  const [latestOffer] = record.offers;

  return {
    latestOffer,
    pendingOffer,
    pendingOfferDeadline: pendingOffer?.expiresAt?.toISOString() ?? null,
  };
};

export const toStudentApplicationListItem = (input: {
  attemptNumber: number;
  interview: StudentInterviewSummary | null;
  postingVisible: boolean;
  previousAttempts: readonly ApplicationAttemptSummary[];
  reapply: StudentReapplyState;
  record: StudentApplicationRecord;
}) => {
  const { interview } = input;

  return Result.map(
    decodeRowResult(studentApplicationRecordSchema, input.record),
    (record) => {
      const offer = studentListOfferFor(record);
      const identity = studentListIdentityFor(record);
      const interviewActive = interviewActiveFor(record.status, interview);

      const nextStep = listNextStepFor({
        hasPendingOffer: offer.pendingOffer !== undefined,
        interviewActive,
        interviewScheduledAt: interview?.scheduledAt ?? null,
        pendingOfferDeadline: offer.pendingOfferDeadline,
      });

      return {
        applicationId: record.slug,
        attemptNumber: input.attemptNumber,
        branchName: identity.branchName,
        canWithdraw: canWithdrawApplicationStatus(record.status),
        companyName: identity.companyName,
        companySlug: record.posting.company.slug,
        interview,
        location: identity.location,
        nextActor: nextActorFor({
          dbStatus: record.status,
          interview,
        }),
        nextStepAt: nextStep.at,
        nextStepNote: nextStep.note,
        offerDeadline: offer.pendingOfferDeadline,
        offerId: offer.latestOffer?.slug ?? null,
        offerStatus: offer.latestOffer?.status ?? null,
        pendingOfferId: offer.pendingOffer?.slug ?? null,
        postingClosed: !input.postingVisible,
        postingSlug: record.posting.slug,
        postingTitle: identity.postingTitle,
        postingVisible: input.postingVisible,
        previousAttempts: [...input.previousAttempts],
        programCode: studentProgramCode(record),
        programName: studentProgramName(record),
        reapply: input.reapply,
        status: record.status,
        submittedAt: record.appliedAt.toISOString(),
        withdrawalReason: record.withdrawalReason,
        yearLevel: record.enrollment?.yearLevel ?? 0,
      } satisfies StudentApplicationListItem;
    }
  );
};

const statusLabelForReview = (status: string) => {
  switch (status) {
    case "submitted": {
      return "Submitted";
    }

    case "under_review": {
      return "Under review";
    }

    case "shortlisted": {
      return "Shortlisted";
    }

    case "offered": {
      return "Offer received";
    }

    case "offer_accepted": {
      return "Offer accepted";
    }

    case "offer_declined": {
      return "Offer declined";
    }

    case "rejected": {
      return "Rejected";
    }

    case "withdrawn": {
      return "Withdrawn";
    }

    case "closed": {
      return "Closed";
    }

    case "expired": {
      return "Offer expired";
    }

    default: {
      return status;
    }
  }
};

const interviewModeLabel = (mode: string | null) => {
  if (mode === "phone") {
    return "Phone";
  }

  if (mode === "video") {
    return "Video";
  }

  return "Onsite";
};

const philippineDateTimeLabel = (value: Date | string | null | undefined) => {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return `${new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    timeZone: "Asia/Manila",
    year: "numeric",
  }).format(date)} PHT`;
};

interface TimelineEventInput {
  metadata: Schema.JsonObject | null;
  offersBySlug: Map<string, { expiresAt: Date | null }>;
  row: AuditWithActor;
}

interface TimelineEventParts {
  detail: string | null;
  kind: StudentApplicationEvent["kind"];
  title: string;
}

const submitTimelineDetail = (metadata: Schema.JsonObject | null) => {
  const docs = nestedRecord(metadata, "documents");
  const resume = nestedRecord(docs, "resume");
  const endorsement = nestedRecord(docs, "endorsement");
  const parts: string[] = [];

  if (resume !== null) {
    parts.push(`Resume: ${stringField(resume, "fileName") ?? "submitted"}`);
  }

  if (endorsement !== null) {
    parts.push(
      `Endorsement: ${stringField(endorsement, "fileName") ?? "submitted"}`
    );
  }

  return parts.length > 0 ? parts.join(" · ") : null;
};

const reapplyTimelineDetail = (metadata: Schema.JsonObject | null) => {
  const previousStatus = stringField(metadata, "previousStatus");

  return previousStatus === null
    ? "A new attempt for the same posting."
    : `A new attempt after a previous ${statusLabelForReview(previousStatus).toLowerCase()} application.`;
};

const reviewTimelineTitle = (metadata: Schema.JsonObject | null) => {
  const to = stringField(metadata, "to") ?? "";

  return `Application moved to ${statusLabelForReview(to)}`;
};

const interviewTimelineDetail = (metadata: Schema.JsonObject | null) => {
  const scheduledAt = stringField(metadata, "scheduledAt");
  const mode = interviewModeLabel(stringField(metadata, "mode"));
  const notes = stringField(metadata, "notes");
  const when = philippineDateTimeLabel(scheduledAt) ?? "a scheduled time";

  return [`${mode} interview`, when, notes].filter(Boolean).join(" · ");
};

const offerSendTimelineDetail = (input: TimelineEventInput) => {
  const offer =
    input.row.entitySlug === null
      ? undefined
      : input.offersBySlug.get(input.row.entitySlug);

  const deadline = philippineDateTimeLabel(offer?.expiresAt ?? null);

  return deadline === null ? null : `Respond by ${deadline}.`;
};

const withdrawOfferTimelineParts: (
  input: TimelineEventInput
) => TimelineEventParts = ({ row }) => ({
  detail: row.reason ?? "The employer withdrew the offer.",
  kind: "offer",
  title: "Offer withdrawn",
});

const offerAcceptanceTimelineDetail = (metadata: Schema.JsonObject | null) => {
  const closed = metadata?.["competingApplicationsClosed"];
  const offers = metadata?.["competingOffersWithdrawn"];
  const requests = metadata?.["externalRequestsClosed"];

  if (
    !Predicate.isNumber(closed) ||
    !Predicate.isNumber(offers) ||
    !Predicate.isNumber(requests)
  ) {
    return null;
  }

  return `Closed ${closed} competing ${closed === 1 ? "application" : "applications"}, withdrew ${offers} ${offers === 1 ? "offer" : "offers"} and closed ${requests} external ${requests === 1 ? "request" : "requests"}.`;
};

const interviewChangeTimelineDetail = (metadata: Schema.JsonObject | null) => {
  const previous = philippineDateTimeLabel(
    stringField(metadata, "previousScheduledAt")
  );

  const next = philippineDateTimeLabel(stringField(metadata, "scheduledAt"));
  const reason = stringField(metadata, "reason");

  if (previous !== null && next !== null) {
    return `${previous} to ${next}${reason === null ? "" : ` · ${reason}`}`;
  }

  return reason;
};

const interviewAttendanceTimelineDetail = (
  metadata: Schema.JsonObject | null
) => {
  const outcome = stringField(metadata, "outcome");
  const note = stringField(metadata, "attendanceNote");

  return [outcome === null ? null : `Outcome: ${outcome}`, note]
    .filter(Boolean)
    .join(" · ");
};

const timelineEventPartsByAction = new Map<
  string,
  (input: TimelineEventInput) => TimelineEventParts
>([
  [
    "application.closed",
    ({ row }) => ({
      detail: row.reason,
      kind: "closed",
      title: "Application closed",
    }),
  ],
  [
    "application.interview",
    ({ metadata }) => ({
      detail: interviewTimelineDetail(metadata),
      kind: "interview",
      title: "Interview scheduled",
    }),
  ],
  [
    "application.interview_attendance",
    ({ metadata }) => ({
      detail: interviewAttendanceTimelineDetail(metadata),
      kind: "interview_attendance",
      title: "Interview attendance recorded",
    }),
  ],
  [
    "application.interview_cancel",
    ({ row }) => ({
      detail: row.reason ?? "The interview was cancelled.",
      kind: "interview",
      title: "Interview cancelled",
    }),
  ],
  [
    "application.interview_change",
    ({ metadata }) => ({
      detail: interviewChangeTimelineDetail(metadata),
      kind: "interview",
      title: "Interview time changed",
    }),
  ],
  [
    "application.interview_reschedule_accept",
    ({ metadata }) => ({
      detail: interviewChangeTimelineDetail(metadata),
      kind: "interview_reschedule_decision",
      title: "Alternative interview time accepted",
    }),
  ],
  [
    "application.interview_reschedule_alternative",
    ({ metadata, row }) => ({
      detail:
        philippineDateTimeLabel(stringField(metadata, "alternativeStartsAt")) ??
        row.reason,
      kind: "interview_reschedule_decision",
      title: "Alternative interview time proposed",
    }),
  ],
  [
    "application.interview_reschedule_approve",
    ({ metadata, row }) => ({
      detail: interviewChangeTimelineDetail(metadata) ?? row.reason,
      kind: "interview_reschedule_decision",
      title: "Reschedule approved",
    }),
  ],
  [
    "application.interview_reschedule_decline",
    ({ row }) => ({
      detail: row.reason ?? "The reschedule request was declined.",
      kind: "interview_reschedule_decision",
      title: "Reschedule declined",
    }),
  ],
  [
    "application.interview_confirm",
    () => ({
      detail: "Attendance confirmed for the scheduled interview.",
      kind: "interview_confirm",
      title: "Interview attendance confirmed",
    }),
  ],
  [
    "application.interview_reschedule_request",
    ({ row }) => ({
      detail: row.reason,
      kind: "interview_reschedule",
      title: "Reschedule requested",
    }),
  ],
  [
    "application.reapply",
    ({ metadata }) => ({
      detail: reapplyTimelineDetail(metadata),
      kind: "reapply",
      title: "Reapplication submitted",
    }),
  ],
  [
    "application.review",
    ({ metadata, row }) => ({
      detail: row.reason,
      kind: "review",
      title: reviewTimelineTitle(metadata),
    }),
  ],
  [
    "application.submit",
    ({ metadata }) => ({
      detail: submitTimelineDetail(metadata),
      kind: "submit",
      title: "Application submitted",
    }),
  ],
  [
    "application.withdraw",
    ({ row }) => ({
      detail: row.reason,
      kind: "withdraw",
      title: "Application withdrawn",
    }),
  ],
  [
    "external.confirm.application_closed",
    ({ row }) => ({
      detail: row.reason,
      kind: "closed",
      title: "Application closed",
    }),
  ],
  ["external.confirm.offer_withdrawn", withdrawOfferTimelineParts],
  [
    "offer.accept",
    ({ metadata }) => ({
      detail: offerAcceptanceTimelineDetail(metadata),
      kind: "offer",
      title: "Offer accepted",
    }),
  ],
  [
    "offer.decline",
    ({ row }) => ({
      detail: row.reason ?? "The offer was declined.",
      kind: "offer",
      title: "Offer declined",
    }),
  ],
  [
    "offer.expire",
    () => ({
      detail: "The response deadline passed.",
      kind: "expire",
      title: "Offer expired",
    }),
  ],
  [
    "offer.extend",
    ({ row }) => ({
      detail: row.reason ?? "The response deadline changed.",
      kind: "offer",
      title: "Offer deadline extended",
    }),
  ],
  [
    "offer.extension_approved",
    ({ row }) => ({
      detail: row.reason ?? "The extension request was approved.",
      kind: "offer",
      title: "Offer deadline extended",
    }),
  ],
  [
    "offer.extension_denied",
    ({ row }) => ({
      detail: row.reason ?? "The extension request was denied.",
      kind: "offer",
      title: "Extension request declined",
    }),
  ],
  [
    "offer.extension_request",
    ({ metadata, row }) => ({
      detail: stringField(metadata, "requestedUntil") ?? row.reason ?? null,
      kind: "offer",
      title: "Extension requested",
    }),
  ],
  [
    "offer.reissue",
    (input) => ({
      detail: offerSendTimelineDetail(input),
      kind: "offer",
      title: "Offer reissued",
    }),
  ],
  [
    "offer.send",
    (input) => ({
      detail: offerSendTimelineDetail(input),
      kind: "offer",
      title: "Offer sent",
    }),
  ],
  ["offer.withdraw", withdrawOfferTimelineParts],
  ["offer.withdrawn", withdrawOfferTimelineParts],
]);

export const timelineEventFor = (
  rowInput: AuditWithActor,
  offersBySlug: Map<string, { expiresAt: Date | null }>
) =>
  Result.map(decodeRowResult(auditWithActorSchema, rowInput), (row) => {
    const metadata = metadataOf(row.newValues);

    const parts = timelineEventPartsByAction.get(row.action)?.({
      metadata,
      offersBySlug,
      row,
    });

    if (parts === undefined) {
      return null;
    }

    return {
      action: row.action,
      actorName: row.actor?.name ?? null,
      actorRole: row.actorRole ?? "system",
      occurredAt: row.createdAt.toISOString(),
      reason: row.reason,
      ...parts,
    } satisfies StudentApplicationEvent;
  });

const stringArrayField = (record: Schema.JsonObject | null, key: string) => {
  const value = record?.[key];

  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item) => Predicate.isString(item));
};

export const placementConfirmationFor = (
  recordInput: StudentApplicationRecord,
  offerAuditInputs: AuditWithActor[]
) =>
  Result.flatMap(
    Result.all({
      record: decodeRowResult(studentApplicationRecordSchema, recordInput),
      offerAudits: Result.all(
        offerAuditInputs.map((row) =>
          decodeRowResult(auditWithActorSchema, row)
        )
      ),
    }),
    ({ record, offerAudits }) => {
      if (record.placement === null) {
        return Result.succeed(null);
      }

      const acceptRow = offerAudits
        .toReversed()
        .find((row) => row.action === "offer.accept");

      const metadata = metadataOf(acceptRow?.newValues);

      return Result.succeed({
        affectedApplications: stringArrayField(
          metadata,
          "affectedApplications"
        ),
        affectedExternalRequests: stringArrayField(
          metadata,
          "affectedExternalRequests"
        ),
        affectedOffers: stringArrayField(metadata, "affectedOffers"),
        adviserName: record.placement.adviser?.name ?? null,
        counts: {
          competingApplicationsClosed:
            numberField(metadata, "competingApplicationsClosed") ?? 0,
          competingOffersWithdrawn:
            numberField(metadata, "competingOffersWithdrawn") ?? 0,
          externalRequestsClosed:
            numberField(metadata, "externalRequestsClosed") ?? 0,
        },
        placementId: record.placement.slug,
        placementStatus: record.placement.status,
        requiredHoursSnapshot: record.placement.requiredHoursSnapshot,
      } satisfies StudentPlacementConfirmation);
    }
  );

export const documentFromMetadata = (
  value: Schema.JsonObject | null,
  applicationSlug: string,
  fallbackUploadedAt: string,
  kind: StudentSubmittedDocument["kind"],
  label: string
) => {
  if (value === null) {
    return null;
  }

  const id = stringField(value, "slug") ?? stringField(value, "id");

  if (id === null) {
    return null;
  }

  return {
    downloadHref: `/student/applications/${applicationSlug}/documents/${id}`,
    fileName: stringField(value, "fileName") ?? "Document",
    id,
    kind,
    label,
    requirementKey: null,
    uploadedAt: stringField(value, "uploadedAt") ?? fallbackUploadedAt,
  } satisfies StudentSubmittedDocument;
};

export const blockedProblemOf = (input: {
  code: StudentApplyBlockerCode;
  href?: string | null;
}) =>
  ({
    code: input.code,
    href: input.href ?? null,
  }) satisfies StudentDocumentBlocker;

const extensionRequestsOf = (offer: StudentOfferRecord) =>
  offer.extensionRequests.map((request) => ({
    createdAt: request.createdAt.toISOString(),
    decidedAt: request.decidedAt?.toISOString() ?? null,
    decisionReason: request.decisionReason,
    id: request.slug,
    reason: request.reason,
    requestedUntil: request.requestedUntil.toISOString(),
    status: request.status,
  }));

const offerTermsOf = (offer: StudentOfferRecord) => {
  const stored = parseOfferTerms(offer.termsSnapshot);

  if (stored !== null) {
    return stored;
  }

  const appliedBranchId =
    offer.appliedBranchId?.toString() ??
    offer.application.branchId?.toString() ??
    null;

  const offeredBranchId = offer.offeredBranchId?.toString() ?? appliedBranchId;

  return legacyOfferTermsSnapshotFor({
    appliedBranchId,
    deadline: offer.expiresAt ?? offer.createdAt,
    issuedAt: offer.createdAt,
    offeredBranchId,
    offerSlug: offer.slug,
    posting: offer.application.posting,
    senderNote: offer.senderNote,
  });
};

const offerLetterOf = (
  offer: StudentOfferRecord,
  terms: OfferTermsSnapshot
) => {
  const stored = parseOfferLetter(offer.letterSnapshot);

  if (stored !== null) {
    return stored;
  }

  return offerLetterForLegacy({
    studentName: offer.application.student.name,
    terms,
  });
};

const offeredBranchIdFor = (
  offer: StudentOfferRecord,
  terms: OfferTermsSnapshot
) => offer.offeredBranchId?.toString() ?? terms.offeredBranchId;

const appliedBranchIdFor = (
  offer: StudentOfferRecord,
  terms: OfferTermsSnapshot
) =>
  offer.appliedBranchId?.toString() ??
  offer.application.branchId?.toString() ??
  terms.appliedBranchId;

export const toOfferRow = (offerInput: StudentOfferRecord) =>
  Result.map(decodeRowResult(studentOfferRecordSchema, offerInput), (offer) => {
    const terms = offerTermsOf(offer);
    const letter = offerLetterOf(offer, terms);

    const companyPdf =
      offer.companyPdfFile === null ||
      offer.companyPdfFile.scanStatus === "infected"
        ? null
        : {
            fileName: offer.companyPdfFile.originalFilename,
            href: `/student/offers/${offer.slug}/company-pdf`,
            id: offer.companyPdfFile.slug,
          };

    return {
      allowanceCentavos: terms.allowanceCentavos,
      allowanceContext: terms.allowanceContext,
      alternateBranchConsentText: terms.alternateBranchConsentText,
      alternateLocation: terms.alternateLocation,
      applicationId: offer.application.slug,
      applicationStatus: offer.application.status,
      appliedBranchId: appliedBranchIdFor(offer, terms),
      appliedLocation: terms.appliedLocation,
      companyName: terms.companyName,
      companyPdf,
      companySlug: terms.companySlug,
      createdAt: offer.createdAt.toISOString(),
      declineReason: offer.declineReason,
      expectedStartDate: terms.expectedStartDate,
      extensionRequests: extensionRequestsOf(offer),
      id: offer.slug,
      letter,
      location: terms.offeredLocation,
      offeredBranchId: offeredBranchIdFor(offer, terms),
      offeredLocation: terms.offeredLocation,
      previousOfferId:
        offer.previousOffer?.slug ?? offer.previousOfferId?.toString() ?? null,
      respondedAt: offer.respondedAt?.toISOString() ?? null,
      responseDeadline: terms.responseDeadline,
      role: terms.role,
      schedule: terms.schedule,
      senderNote: offer.senderNote,
      status: offer.status,
      versionNo: offer.versionNo,
      withdrawnReason: offer.withdrawnReason,
      workArrangement: terms.workArrangement,
    } satisfies StudentOfferRow;
  });

export const toOfferHistoryItem = (offer: StudentOfferRecord) => {
  const terms = offerTermsOf(offer);
  const letter = offerLetterOf(offer, terms);

  return {
    alternateLocation: terms.alternateLocation,
    appliedBranchId: appliedBranchIdFor(offer, terms),
    appliedLocation: terms.appliedLocation,
    companyPdfFileName:
      offer.companyPdfFile?.scanStatus === "infected"
        ? null
        : (offer.companyPdfFile?.originalFilename ?? null),
    createdAt: offer.createdAt.toISOString(),
    declineReason: offer.declineReason,
    extensionRequests: extensionRequestsOf(offer),
    id: offer.slug,
    letter,
    offeredBranchId: offeredBranchIdFor(offer, terms),
    offeredLocation: terms.offeredLocation,
    previousOfferId:
      offer.previousOffer?.slug ?? offer.previousOfferId?.toString() ?? null,
    respondedAt: offer.respondedAt?.toISOString() ?? null,
    responseDeadline: terms.responseDeadline,
    senderNote: offer.senderNote,
    status: offer.status,
    terms,
    versionNo: offer.versionNo,
    withdrawnReason: offer.withdrawnReason,
  } satisfies OfferHistoryItem;
};

export const sortStudentOfferRows = (rows: StudentOfferRow[]) =>
  rows.toSorted((left, right) => {
    const leftPending = left.status === "pending";
    const rightPending = right.status === "pending";

    if (leftPending !== rightPending) {
      return leftPending ? -1 : 1;
    }

    if (leftPending) {
      return left.responseDeadline.localeCompare(right.responseDeadline);
    }

    return right.createdAt.localeCompare(left.createdAt);
  });

export const postingProgramLabelFor = (posting: {
  eligibleAllPrograms: boolean;
  postingPrograms: readonly { program: { abbreviation: string } }[];
}) => {
  if (posting.eligibleAllPrograms) {
    return "All programs";
  }

  if (posting.postingPrograms.length === 0) {
    return "Not stated";
  }

  return posting.postingPrograms
    .map((row) => row.program.abbreviation)
    .join(", ");
};

const resumeDocumentFor = (record: StudentApplicationRecord) =>
  record.resumeFile === null
    ? null
    : ({
        downloadHref: `/student/applications/${record.slug}/documents/${record.resumeFile.slug}`,
        fileName: record.resumeFile.originalFilename,
        id: record.resumeFile.slug,
        kind: "resume",
        label: "Resume",
        requirementKey: null,
        uploadedAt: record.resumeFile.createdAt.toISOString(),
      } satisfies StudentSubmittedDocument);

const sharingAcknowledged = (
  record: StudentApplicationRecord,
  metadata: Schema.JsonObject | null
) =>
  record.acknowledgedAt !== null ||
  metadata?.["sharingAcknowledged"] === true ||
  metadata?.["sharingAcknowledged"] === "true";

const submitFactsFor = (
  applicationAudits: AuditWithActor[],
  record: StudentApplicationRecord
) => {
  const submitRow = applicationAudits
    .toReversed()
    .find((row) => row.action === "application.submit");

  const submitMeta = metadataOf(submitRow?.newValues ?? null);
  const submitDocs = nestedRecord(submitMeta, "documents");
  const appliedAt = record.appliedAt.toISOString();

  const acknowledged = sharingAcknowledged(record, submitMeta);

  return {
    acknowledgedAt:
      record.acknowledgedAt?.toISOString() ??
      (acknowledged
        ? (stringField(submitMeta, "acknowledgedAt") ??
          submitRow?.createdAt.toISOString() ??
          appliedAt)
        : null),
    acknowledgmentText:
      record.acknowledgmentText ??
      (acknowledged
        ? (stringField(submitMeta, "acknowledgmentText") ??
          sharingAcknowledgmentText)
        : null),
    consentAt:
      stringField(submitMeta, "consentAt") ??
      submitRow?.createdAt.toISOString() ??
      appliedAt,
    consentText: stringField(submitMeta, "consentText") ?? consentText,
    coverNote: record.coverNote ?? stringField(submitMeta, "coverNote"),
    endorsement: documentFromMetadata(
      nestedRecord(submitDocs, "endorsement"),
      record.slug,
      appliedAt,
      "endorsement_letter",
      "Endorsement letter"
    ),
  };
};

const interviewActionsFor = (
  status: StudentApplicationRecord["status"],
  interview: StudentInterviewSummary | null
) => ({
  canConfirm:
    interview !== null &&
    interview.cancelled !== true &&
    !interview.confirmed &&
    !interview.pendingReschedule &&
    canWithdrawApplicationStatus(status),
  canRequestReschedule:
    interview !== null &&
    interview.cancelled !== true &&
    !interview.pendingReschedule &&
    canWithdrawApplicationStatus(status),
});

const latestOfferSummaryFor = (
  offer: StudentApplicationRecord["offers"][number] | undefined
) => {
  if (offer === undefined) {
    return null;
  }

  return {
    deadline: (offer.expiresAt ?? offer.createdAt).toISOString(),
    href: `/student/offers/${offer.slug}`,
    id: offer.slug,
    respondedAt: offer.respondedAt?.toISOString() ?? null,
    status: offer.status,
  };
};

const detailTimelineFor = (input: {
  applicationAudits: AuditWithActor[];
  offerAudits: AuditWithActor[];
  record: StudentApplicationRecord;
}) => {
  const offersBySlug = new Map(
    input.record.offers.map((offer) => [offer.slug, offer] as const)
  );

  const combinedAudits = [
    ...input.applicationAudits,
    ...input.offerAudits,
  ].toSorted(compareAuditOrder);

  return Result.map(
    Result.all(
      combinedAudits.map((row) => timelineEventFor(row, offersBySlug))
    ),
    (events) => {
      const timeline: StudentApplicationEvent[] = events.filter(
        (event): event is StudentApplicationEvent => event !== null
      );

      if (timeline.some((event) => event.kind === "submit")) {
        return timeline;
      }

      return [
        {
          action: "application.submit",
          actorName: input.record.student.name,
          actorRole: "student",
          detail: null,
          kind: "submit",
          occurredAt: input.record.appliedAt.toISOString(),
          reason: null,
          title: "Application submitted",
        } satisfies StudentApplicationEvent,
        ...timeline,
      ];
    }
  );
};

export const studentApplicationDetailFor = (input: {
  applicationAudits: AuditWithActor[];
  base: StudentApplicationListItem;
  interview: StudentInterviewSummary | null;
  interviews?: readonly StudentInterviewSummary[];
  offerAudits: AuditWithActor[];
  postingVisible: boolean;
  record: StudentApplicationRecord;
}) => {
  const { base, interview } = input;

  return Result.flatMap(
    Result.all({
      applicationAudits: Result.all(
        input.applicationAudits.map((row) =>
          decodeRowResult(auditWithActorSchema, row)
        )
      ),
      offerAudits: Result.all(
        input.offerAudits.map((row) =>
          decodeRowResult(auditWithActorSchema, row)
        )
      ),
      record: decodeRowResult(studentApplicationRecordSchema, input.record),
    }),
    ({ applicationAudits, offerAudits, record }) =>
      Result.flatMap(
        Result.all({
          placementConfirmation: placementConfirmationFor(record, offerAudits),
          timeline: detailTimelineFor({
            applicationAudits,
            offerAudits,
            record,
          }),
        }),
        ({ placementConfirmation, timeline }) => {
          const [latestOffer] = record.offers;

          const pendingOffer = record.offers.find(
            (offer) => offer.status === "pending"
          );

          const facts = submitFactsFor(applicationAudits, record);
          const terms = termsSnapshotOf(record.termsSnapshot);

          const snapshotDocuments = submittedDocumentsFromSnapshot(
            record.documentsSnapshot,
            record.slug
          );

          const resume =
            snapshotDocuments.find((document) => document.kind === "resume") ??
            resumeDocumentFor(record);

          const endorsement =
            snapshotDocuments.find(
              (document) => document.kind === "endorsement_letter"
            ) ?? facts.endorsement;

          const submittedDocuments =
            snapshotDocuments.length > 0
              ? snapshotDocuments
              : [resume, endorsement].filter(
                  (document): document is StudentSubmittedDocument =>
                    document !== null
                );

          const branchName = branchNameOf(terms, record) ?? base.branchName;

          return Result.succeed({
            ...base,
            ...facts,
            branchName,
            endorsement,
            interview,
            interviews: interviewsListOf(input.interviews, interview),
            interviewActions: interviewActionsFor(record.status, interview),
            location: branchName ?? terms?.location ?? base.location,
            offer: latestOfferSummaryFor(latestOffer),
            pendingOfferId: pendingOffer?.slug ?? null,
            placementConfirmation,
            postingClosed: !input.postingVisible,
            postingExpectedStartDate:
              terms?.expectedStartDate ??
              dateOnly(record.posting.expectedStartDate),
            postingTitle: terms?.title ?? base.postingTitle,
            postingVisible: input.postingVisible,
            postingWorkArrangement:
              terms?.workArrangement ?? record.posting.workArrangement,
            rejectionReason: record.rejectionReason,
            resume,
            submittedDocuments,
            submittedTerms: terms,
            timeline,
          } satisfies StudentApplicationDetail);
        }
      )
  );
};

const decodeStudentPostingRecord = (posting: StudentPostingRecord) =>
  decodeRowResult(studentPostingRecordSchema, posting);

type StudentPostingFacts = Schema.Schema.Type<
  typeof studentPostingRecordSchema
>;

const decodeEnrollmentRecord = (record: EnrollmentRecord) =>
  decodeRowResult(enrollmentRecordSchema, record);

type EnrollmentFacts = Schema.Schema.Type<typeof enrollmentRecordSchema>;

const applicationBlockersFor = (input: {
  existingApplication: { slug: string } | null;
  hasPlacement: boolean;
  posting: StudentPostingFacts;
  priorAttempt: { slug: string; status: string } | null;
}) => {
  const blocked: StudentDocumentBlocker[] = [];

  if (input.existingApplication !== null) {
    blocked.push(
      blockedProblemOf({
        code: "already_applied",
        href: `/student/applications/${input.existingApplication.slug}`,
      })
    );
  }

  if (input.priorAttempt !== null && !input.posting.allowReapply) {
    blocked.push(
      blockedProblemOf({
        code: "reapply_blocked",
        href: "/student/postings",
      })
    );
  }

  if (input.hasPlacement) {
    blocked.push(
      blockedProblemOf({
        code: "ongoing_placement",
        href: "/student/placement",
      })
    );
  }

  return blocked;
};

const eligibilityBlockersFor = (input: {
  activeEnrollment: EnrollmentRecord | null;
  posting: StudentPostingFacts;
}) => {
  const blocked = eligibilityProblemReasonsFor({
    enrollment: input.activeEnrollment,
    hasPlacement: false,
    posting: input.posting,
  }).map((reason) =>
    blockedProblemOf({
      code: reason,
      href: "/student/profile",
    })
  );

  return blocked;
};

const documentWarningsFor = (
  documents: StudentDocumentLibrary,
  checklist: readonly StudentApplicationRequirement[]
) => {
  const warnings: StudentDocumentBlocker[] = [];

  if (
    checklist.some((item) => item.kind === "resume") &&
    documents.resumes.length === 0
  ) {
    warnings.push(
      blockedProblemOf({
        code: "missing_resume",
        href: "/student/documents",
      })
    );
  }

  if (
    checklist.some((item) => item.kind === "endorsement_letter") &&
    documents.endorsements.length === 0
  ) {
    warnings.push(
      blockedProblemOf({
        code: "missing_endorsement",
        href: "/student/documents",
      })
    );
  }

  if (
    checklist.some((item) => item.kind === "additional_document") &&
    documents.others.length === 0
  ) {
    warnings.push(
      blockedProblemOf({
        code: "missing_requirement",
        href: "/student/documents",
      })
    );
  }

  return warnings;
};

const postingFactsFor = (posting: StudentPostingFacts) =>
  ({
    allowanceCategory: posting.allowanceCategory,
    allowanceCentavos:
      posting.allowanceCentavos === null
        ? null
        : Number(posting.allowanceCentavos),
    allowanceContext: allowanceContextFor(posting),
    applicationRequirements: posting.applicationRequirements ?? [],
    branchBased: posting.branchBased,
    companyIndustry: posting.company.industry,
    companyName: posting.company.registeredName,
    companySlug: posting.company.slug,
    deadline: postingIntakeLastDay(posting.deadline),
    description: posting.description,
    eligibleAllPrograms: posting.eligibleAllPrograms,
    expectedStartDate: dateOnly(posting.expectedStartDate),
    location: posting.location,
    programLabel: postingProgramLabelFor(posting),
    qualifications: posting.qualifications,
    responsibilities: posting.responsibilities,
    schedule: posting.schedule,
    slug: posting.slug,
    title: posting.positionTitle,
    workArrangement: posting.workArrangement,
  }) satisfies StudentApplyContext["posting"];

const enrollmentProgramFor = (enrollment: EnrollmentFacts | null) => ({
  programAbbreviation: enrollment?.program.abbreviation ?? "Not enrolled",
  programName: enrollment?.program.name ?? "No active program",
  sectionName: enrollment?.section?.generatedName ?? null,
  yearLevel: enrollment?.yearLevel ?? 0,
});

const applicantFor = (input: {
  allSkills: string[];
  matchedSkills: string[];
  program: ReturnType<typeof enrollmentProgramFor>;
  profile: { studentId: string | null } | null;
  user: {
    email: string;
    name: string;
    phoneNumber: string | null;
  } | null;
}) =>
  ({
    email: input.user?.email ?? "",
    fullName: input.user?.name ?? "",
    phone: input.user?.phoneNumber ?? null,
    programAbbreviation: input.program.programAbbreviation,
    programName: input.program.programName,
    relevantSkills:
      input.matchedSkills.length > 0
        ? input.matchedSkills
        : input.allSkills.slice(0, 8),
    sectionName: input.program.sectionName,
    studentId: input.profile?.studentId ?? null,
    yearLevel: input.program.yearLevel,
  }) satisfies StudentApplyContext["applicant"];

const defaultResumeIdFor = (documents: StudentDocumentLibrary) =>
  documents.resumes.find((document) => document.isProfileResume)?.id ??
  documents.resumes[0]?.id ??
  null;

export const postingBranchesFor = (posting: StudentPostingFacts, now: Date) =>
  posting.branches.map((branch) => ({
    cutoff: branchCutoff(posting.deadline, branch).toISOString(),
    accepting:
      branch.closedAt === null &&
      postingIntakeProblem(posting, now, String(branch.id)) === null,
    address: branch.location.address,
    closedAt: branch.closedAt?.toISOString() ?? null,
    closeReason: branch.closeReason,
    id: String(branch.id),
    target: branch.target,
  }));

export const recipientForPosting = (posting: StudentPostingFacts) =>
  ({
    address: posting.company.address,
    companyName: posting.company.registeredName,
    contactEmail: posting.company.contactEmail,
    contactPhone: posting.company.contactPhone,
    representativeName:
      posting.company.companyRepresentatives[0]?.fullName ?? null,
  }) satisfies StudentApplyContext["recipient"];

export const termsSnapshotFor = (
  posting: StudentPostingFacts,
  branch: StudentPostingFacts["branches"][number] | null
) =>
  ({
    allowanceCategory: posting.allowanceCategory,
    allowanceCentavos:
      posting.allowanceCentavos === null
        ? null
        : Number(posting.allowanceCentavos),
    allowanceContext: allowanceContextFor(posting),
    applicationRequirements: posting.applicationRequirements ?? [],
    branchId: branch === null ? null : String(branch.id),
    branchName: branch?.location.address ?? null,
    companyName: posting.company.registeredName,
    companySlug: posting.company.slug,
    deadline:
      branch === null
        ? postingIntakeLastDay(posting.deadline)
        : branchCutoff(posting.deadline, branch).toISOString().slice(0, 10),
    description: posting.description,
    eligibleAllPrograms: posting.eligibleAllPrograms,
    expectedStartDate: dateOnly(posting.expectedStartDate),
    location: branch?.location.address ?? posting.location,
    programLabel: postingProgramLabelFor(posting),
    qualifications: posting.qualifications,
    responsibilities: posting.responsibilities,
    schedule: posting.schedule,
    title: posting.positionTitle,
    workArrangement: posting.workArrangement,
  }) satisfies StudentApplicationTerms;

export const toStudentApplyContext = (input: {
  activeEnrollment: EnrollmentRecord | null;
  documents: StudentDocumentLibrary;
  draft: StudentApplicationDraft | null;
  endorsementRequired: boolean;
  existingApplication: { slug: string } | null;
  latestEnrollment: EnrollmentRecord | null;
  now: Date;
  placement: { id: bigint; slug: string; status: string } | null;
  posting: StudentPostingRecord;
  priorAttempt: { slug: string; status: string } | null;
  profile: { studentId: string | null } | null;
  skillRows: readonly { skill: { name: string; slug: string } }[];
  user: {
    email: string;
    name: string;
    phoneNumber: string | null;
  } | null;
}) => {
  const enrollmentInput = input.activeEnrollment ?? input.latestEnrollment;

  return Result.flatMap(
    Result.all({
      enrollment:
        enrollmentInput === null
          ? Result.succeed(null)
          : decodeEnrollmentRecord(enrollmentInput),
      placement:
        input.placement === null
          ? Result.succeed(null)
          : decodeRowResult(placementSummarySchema, input.placement),
      posting: decodeStudentPostingRecord(input.posting),
    }),
    ({ enrollment, placement, posting }) => {
      const postingSkillSlugs = new Set(
        posting.postingSkills.map((row) => row.skill.slug)
      );

      const matchedSkills = input.skillRows
        .map((row) => row.skill)
        .filter((skill) => postingSkillSlugs.has(skill.slug))
        .map((skill) => skill.name);

      const allSkills = input.skillRows
        .map((row) => row.skill)
        .map((skill) => skill.name)
        .toSorted((left, right) => left.localeCompare(right));

      const blocked = [
        ...applicationBlockersFor({
          existingApplication: input.existingApplication,
          hasPlacement: placement !== null,
          posting,
          priorAttempt: input.priorAttempt,
        }),
        ...eligibilityBlockersFor({
          activeEnrollment: input.activeEnrollment,
          posting,
        }),
      ];

      const checklist = applicationChecklistFor({
        endorsementRequired: input.endorsementRequired,
        postingRequirements: posting.applicationRequirements ?? [],
      });

      const warnings = documentWarningsFor(input.documents, checklist);
      const branches = postingBranchesFor(posting, input.now);

      const draftResumeId = input.documents.resumes.some(
        (document) => document.id === input.draft?.resumeDocumentId
      )
        ? (input.draft?.resumeDocumentId ?? null)
        : null;

      const draftEndorsementId = input.documents.endorsements.some(
        (document) => document.id === input.draft?.endorsementDocumentId
      )
        ? (input.draft?.endorsementDocumentId ?? null)
        : null;

      return Result.succeed({
        applicant: applicantFor({
          allSkills,
          matchedSkills,
          program: enrollmentProgramFor(enrollment),
          profile: input.profile,
          user: input.user,
        }),
        blocked,
        branches,
        checklist,
        defaultEndorsementId:
          draftEndorsementId ?? input.documents.endorsements[0]?.id ?? null,
        defaultResumeId: draftResumeId ?? defaultResumeIdFor(input.documents),
        documents: input.documents,
        draft: input.draft,
        endorsementRequired: input.endorsementRequired,
        existingApplicationSlug: input.existingApplication?.slug ?? null,
        posting: postingFactsFor(posting),
        recipient: recipientForPosting(posting),
        warnings,
      } satisfies StudentApplyContext);
    }
  );
};

export const toStudentOfferDetail = (
  offerInput: StudentOfferRecord,
  preview: StudentOfferDetail["preview"],
  historyInputs: readonly StudentOfferRecord[] = []
) =>
  Result.flatMap(
    decodeRowResult(studentOfferRecordSchema, offerInput),
    (offer) => {
      const { posting } = offer.application;
      const terms = offerTermsOf(offer);
      const appliedBranchId = appliedBranchIdFor(offer, terms);
      const offeredBranchId = offeredBranchIdFor(offer, terms);

      const availableLocations: OfferBranchLocation[] = posting.branches.map(
        (branch) => ({
          address: branch.location.address,
          applied: String(branch.id) === appliedBranchId,
          id: String(branch.id),
          offered: String(branch.id) === offeredBranchId,
          target: branch.target,
        })
      );

      return Result.map(
        toOfferRow(offer),
        (offerRow) =>
          ({
            ...offerRow,
            applicationHref: `/student/applications/${offer.application.slug}`,
            availableLocations,
            description: terms.description,
            duties: terms.duties,
            history: historyInputs.map(toOfferHistoryItem),
            preferredSkills: [...terms.preferredSkills],
            preview,
            programLabel: terms.programLabel,
            qualifications: terms.qualifications,
            requiredSkills: [...terms.requiredSkills],
          }) satisfies StudentOfferDetail
      );
    }
  );

export const toApplicationDocumentResponse = (file: {
  mimeType: string;
  originalFilename: string;
  storageKey: string;
}) => ({
  fileName: file.originalFilename,
  mimeType: file.mimeType,
  storageKey: file.storageKey,
});
