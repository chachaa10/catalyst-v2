import type {
  ApplicationStatus as DbApplicationStatus,
  OfferStatus as DbOfferStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import type {
  ApplicationDetail,
  ApplicationRow,
  OfferRow,
  StudentApplicationDetail,
  StudentApplicationEvent,
  StudentApplicationListItem,
  StudentApplyContext,
  StudentDocumentBlocker,
  StudentDocumentLibrary,
  StudentInterviewSummary,
  StudentOfferDetail,
  StudentOfferRow,
  StudentPlacementConfirmation,
  StudentReapplyState,
  StudentSubmittedDocument,
} from "@core/modules/applications/domain/application";
import {
  consentText,
  sharingAcknowledgmentText,
} from "@core/modules/applications/domain/application-policy";
import type { ApplicationStatus } from "@core/modules/applications/domain/application-policy";
import {
  canWithdrawApplicationStatus,
  eligibilityProblemReasonsFor,
  nextActorFor,
  philippineDeadlineEndMs,
} from "@core/modules/applications/domain/application-rules";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { Schema } from "effect";
import { Predicate, Result } from "effect";

import {
  applicationRecordSchema,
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
import type {
  EnrollmentRecord,
  StudentApplicationRecord,
  StudentOfferRecord,
  StudentPostingRecord,
} from "./student-shared";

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

export const applicationSelect = {
  appliedAt: true,
  enrollment: {
    select: {
      program: { select: { abbreviation: true } },
      programId: true,
      yearLevel: true,
    },
  },
  enrollmentId: true,
  id: true,
  offers: {
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, expiresAt: true, slug: true, status: true },
    take: 1,
  },
  posting: {
    select: {
      company: { select: { registeredName: true } },
      companyId: true,
      id: true,
      positionTitle: true,
      postingPrograms: {
        orderBy: { programId: "asc" },
        select: { program: { select: { abbreviation: true } } },
        take: 1,
      },
      slug: true,
    },
  },
  rejectionReason: true,
  resumeFile: { select: { slug: true } },
  resumeFileId: true,
  slug: true,
  status: true,
  student: { select: { name: true } },
  studentId: true,
} as const satisfies Prisma.ApplicationSelect;

export type ApplicationRecord = Prisma.ApplicationGetPayload<{
  select: typeof applicationSelect;
}>;

const programCodeFor = (record: ApplicationRecord) => {
  const first = record.posting.postingPrograms[0]?.program.abbreviation;

  if (first !== undefined && first.length > 0) {
    return first;
  }

  return record.enrollment?.program.abbreviation ?? "";
};

const nextStepFor = (record: ApplicationRecord) => {
  const [offer] = record.offers;

  if (offer === undefined || offer.status !== "pending") {
    return { at: null, note: null };
  }

  return {
    at: offer.expiresAt?.toISOString() ?? null,
    note: "Answer the offer",
  };
};

export const toRow = (recordInput: ApplicationRecord) =>
  Result.map(
    decodeRowResult(applicationRecordSchema, recordInput),
    (record) => {
      const [offer] = record.offers;
      const nextStep = nextStepFor(record);

      return {
        applicationId: record.slug,
        companyName: record.posting.company.registeredName,
        nextStepAt: nextStep.at,
        nextStepNote: nextStep.note,
        offerDeadline: offer?.expiresAt?.toISOString() ?? null,
        offerStatus:
          offer === undefined ? null : offerStatusToDomain(offer.status),
        postingId: record.posting.slug,
        postingTitle: record.posting.positionTitle,
        programCode: programCodeFor(record),
        status: applicationStatusToDomain(record.status),
        studentName: record.student.name,
        submittedAt: record.appliedAt.toISOString(),
        yearLevel: record.enrollment?.yearLevel ?? 0,
      } satisfies ApplicationRow;
    }
  );

export const toDetail = (recordInput: ApplicationRecord) =>
  Result.flatMap(
    decodeRowResult(applicationRecordSchema, recordInput),
    (record) => {
      const [offer] = record.offers;

      return Result.map(
        toRow(record),
        (row) =>
          ({
            ...row,
            consentAt: record.appliedAt.toISOString(),
            endorsementDocumentId: null,
            interview: null,
            offerId: offer?.slug ?? null,
            rejectionReason: record.rejectionReason,
            resumeDocumentId: record.resumeFile?.slug ?? "",
          }) satisfies ApplicationDetail
      );
    }
  );

interface OfferRowSource {
  applicationSlug: string;
  createdAt: Date;
  expiresAt: Date | null;
  slug: string;
  status: DbOfferStatus;
}

export const toOffer = (offerInput: OfferRowSource) =>
  Result.map(
    decodeRowResult(offerRowSourceSchema, offerInput),
    (offer) =>
      ({
        applicationId: offer.applicationSlug,
        id: offer.slug,
        responseDeadline: (offer.expiresAt ?? offer.createdAt).toISOString(),
        status: offerStatusToDomain(offer.status),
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
  newValues: Prisma.JsonValue;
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

      return {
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

export const allowanceContextFor = (posting: StudentPostingRecord) =>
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

export const toStudentApplicationListItem = (input: {
  interview: StudentInterviewSummary | null;
  postingVisible: boolean;
  reapply: StudentReapplyState;
  record: StudentApplicationRecord;
}) => {
  const { interview } = input;

  return Result.map(
    decodeRowResult(studentApplicationRecordSchema, input.record),
    (record) => {
      const pendingOffer = record.offers.find(
        (offer) => offer.status === "pending"
      );

      const [latestOffer] = record.offers;

      const pendingOfferDeadline =
        pendingOffer?.expiresAt?.toISOString() ?? null;

      const interviewActive = interviewActiveFor(record.status, interview);

      const nextStep = listNextStepFor({
        hasPendingOffer: pendingOffer !== undefined,
        interviewActive,
        interviewScheduledAt: interview?.scheduledAt ?? null,
        pendingOfferDeadline,
      });

      return {
        applicationId: record.slug,
        canWithdraw: canWithdrawApplicationStatus(record.status),
        companyName: record.posting.company.registeredName,
        companySlug: record.posting.company.slug,
        interview,
        location: record.posting.location,
        nextActor: nextActorFor({
          dbStatus: record.status,
          interview,
        }),
        nextStepAt: nextStep.at,
        nextStepNote: nextStep.note,
        offerDeadline: pendingOfferDeadline,
        offerId: latestOffer?.slug ?? null,
        offerStatus: latestOffer?.status ?? null,
        pendingOfferId: pendingOffer?.slug ?? null,
        postingClosed: !input.postingVisible,
        postingSlug: record.posting.slug,
        postingTitle: record.posting.positionTitle,
        postingVisible: input.postingVisible,
        programCode: studentProgramCode(record),
        programName: studentProgramName(record),
        reapply: input.reapply,
        status: record.status,
        submittedAt: record.appliedAt.toISOString(),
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
  metadata: Prisma.JsonObject | null;
  offersBySlug: Map<string, StudentApplicationRecord["offers"][number]>;
  row: AuditWithActor;
}

interface TimelineEventParts {
  detail: string | null;
  kind: StudentApplicationEvent["kind"];
  title: string;
}

const submitTimelineDetail = (metadata: Prisma.JsonObject | null) => {
  const docs = nestedRecord(metadata, "documents");
  const resume = nestedRecord(docs, "resume");
  const endorsement = nestedRecord(docs, "endorsement");
  const parts: string[] = [];

  if (resume !== null) {
    parts.push(`Résumé: ${stringField(resume, "fileName") ?? "submitted"}`);
  }

  if (endorsement !== null) {
    parts.push(
      `Endorsement: ${stringField(endorsement, "fileName") ?? "submitted"}`
    );
  }

  return parts.length > 0 ? parts.join(" · ") : null;
};

const reapplyTimelineDetail = (metadata: Prisma.JsonObject | null) => {
  const previousStatus = stringField(metadata, "previousStatus");

  return previousStatus === null
    ? "A new attempt for the same posting."
    : `A new attempt after a previous ${statusLabelForReview(previousStatus).toLowerCase()} application.`;
};

const reviewTimelineTitle = (metadata: Prisma.JsonObject | null) => {
  const to = stringField(metadata, "to") ?? "";

  return `Application moved to ${statusLabelForReview(to)}`;
};

const interviewTimelineDetail = (metadata: Prisma.JsonObject | null) => {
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

const offerAcceptanceTimelineDetail = (metadata: Prisma.JsonObject | null) => {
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
  offersBySlug: Map<string, StudentApplicationRecord["offers"][number]>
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

const stringArrayField = (record: Prisma.JsonObject | null, key: string) => {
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
  value: Prisma.JsonObject | null,
  applicationSlug: string,
  fallbackUploadedAt: string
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
    uploadedAt: stringField(value, "uploadedAt") ?? fallbackUploadedAt,
  } satisfies StudentSubmittedDocument;
};

export const blockedProblemOf = (input: {
  actionLabel?: string;
  code: string;
  href?: string | null;
  message: string;
  nextStep: string;
}) =>
  ({
    actionLabel: input.actionLabel ?? "View details",
    code: input.code,
    href: input.href ?? null,
    message: input.message,
    nextStep: input.nextStep,
  }) satisfies StudentDocumentBlocker;

export const toOfferRow = (offerInput: StudentOfferRecord) =>
  Result.map(decodeRowResult(studentOfferRecordSchema, offerInput), (offer) => {
    const { posting } = offer.application;

    return {
      allowanceCentavos:
        posting.allowanceCentavos === null
          ? null
          : Number(posting.allowanceCentavos),
      allowanceContext: allowanceContextFor(posting),
      applicationId: offer.application.slug,
      applicationStatus: offer.application.status,
      companyName: posting.company.registeredName,
      companySlug: posting.company.slug,
      createdAt: offer.createdAt.toISOString(),
      expectedStartDate: dateOnly(posting.expectedStartDate),
      id: offer.slug,
      location: posting.location,
      respondedAt: offer.respondedAt?.toISOString() ?? null,
      responseDeadline: (offer.expiresAt ?? offer.createdAt).toISOString(),
      role: posting.positionTitle,
      schedule: posting.schedule,
      senderNote: offer.senderNote,
      status: offer.status,
      workArrangement: posting.workArrangement,
    } satisfies StudentOfferRow;
  });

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

export const postingProgramLabelFor = (posting: StudentPostingRecord) => {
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
    : {
        downloadHref: `/student/applications/${record.slug}/documents/${record.resumeFile.slug}`,
        fileName: record.resumeFile.originalFilename,
        id: record.resumeFile.slug,
        uploadedAt: record.resumeFile.createdAt.toISOString(),
      };

const submitFactsFor = (
  applicationAudits: AuditWithActor[],
  record: StudentApplicationRecord
) => {
  const submitRow = applicationAudits
    .toReversed()
    .find((row) => row.action === "application.submit");

  const submitMeta = metadataOf(submitRow?.newValues);
  const submitDocs = nestedRecord(submitMeta, "documents");
  const appliedAt = record.appliedAt.toISOString();

  const acknowledged =
    submitMeta?.["sharingAcknowledged"] === true ||
    submitMeta?.["sharingAcknowledged"] === "true";

  return {
    acknowledgedAt: acknowledged
      ? (stringField(submitMeta, "acknowledgedAt") ??
        submitRow?.createdAt.toISOString() ??
        appliedAt)
      : null,
    acknowledgmentText: acknowledged
      ? (stringField(submitMeta, "acknowledgmentText") ??
        sharingAcknowledgmentText)
      : null,
    consentAt:
      stringField(submitMeta, "consentAt") ??
      submitRow?.createdAt.toISOString() ??
      appliedAt,
    consentText: stringField(submitMeta, "consentText") ?? consentText,
    coverNote: record.coverNote ?? stringField(submitMeta, "coverNote"),
    endorsement: documentFromMetadata(
      nestedRecord(submitDocs, "endorsement"),
      record.slug,
      appliedAt
    ),
  };
};

const interviewActionsFor = (
  status: StudentApplicationRecord["status"],
  interview: StudentInterviewSummary | null
) => ({
  canConfirm:
    interview !== null &&
    !interview.confirmed &&
    !interview.pendingReschedule &&
    canWithdrawApplicationStatus(status),
  canRequestReschedule:
    interview !== null &&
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

          return Result.succeed({
            ...base,
            ...facts,
            interview,
            interviewActions: interviewActionsFor(record.status, interview),
            offer: latestOfferSummaryFor(latestOffer),
            pendingOfferId: pendingOffer?.slug ?? null,
            placementConfirmation,
            postingClosed: !input.postingVisible,
            postingExpectedStartDate: dateOnly(
              record.posting.expectedStartDate
            ),
            postingVisible: input.postingVisible,
            postingWorkArrangement: record.posting.workArrangement,
            rejectionReason: record.rejectionReason,
            resume: resumeDocumentFor(record),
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

const eligibilityProblemCopy = {
  enrollment_required: "You must be enrolled in the active term.",
  ongoing_placement_exists: "You already hold an ongoing placement.",
  posting_program_mismatch: "This posting is for another program.",
  posting_year_level_too_low: "This posting needs a higher year level.",
} satisfies Record<string, string>;

const postingBlockersFor = (posting: StudentPostingFacts, now: Date) => {
  const blocked: StudentDocumentBlocker[] = [];

  if (
    posting.company.status !== "verified" ||
    posting.company.suspendedAt !== null
  ) {
    blocked.push(
      blockedProblemOf({
        code: "company_unavailable",
        message:
          posting.company.suspendedAt === null
            ? "The company is not verified for recruitment."
            : "The school suspended recruitment for this company.",
        nextStep: "Look for another verified company or check back later.",
        href: "/student/postings",
        actionLabel: "Explore internships",
      })
    );
  }

  if (philippineDeadlineEndMs(posting.deadline) < now.getTime()) {
    blocked.push(
      blockedProblemOf({
        code: "deadline_passed",
        message: "The application deadline passed.",
        nextStep: "The posting no longer accepts applications.",
        href: `/student/postings/${posting.slug}`,
        actionLabel: "View internship",
      })
    );
  }

  return blocked;
};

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
        message: "You already have an ongoing application for this posting.",
        nextStep:
          "Track the existing application instead of submitting another.",
        href: `/student/applications/${input.existingApplication.slug}`,
        actionLabel: "View application",
      })
    );
  }

  if (input.priorAttempt !== null && !input.posting.allowReapply) {
    blocked.push(
      blockedProblemOf({
        code: "reapply_blocked",
        message:
          "This employer does not accept a new application after a rejected or withdrawn attempt.",
        nextStep: "Look for another open posting.",
        href: "/student/postings",
        actionLabel: "Explore internships",
      })
    );
  }

  if (input.hasPlacement) {
    blocked.push(
      blockedProblemOf({
        code: "ongoing_placement",
        message: "You already hold an ongoing placement.",
        nextStep: "Review your current placement before applying again.",
        href: "/student/placement",
        actionLabel: "View placement",
      })
    );
  }

  return blocked;
};

const eligibilityBlockersFor = (input: {
  activeEnrollment: EnrollmentRecord | null;
  freeSlots: number;
  posting: StudentPostingFacts;
}) => {
  const blocked = eligibilityProblemReasonsFor({
    enrollment: input.activeEnrollment,
    hasPlacement: false,
    posting: input.posting,
  }).map((reason) =>
    blockedProblemOf({
      code: "not_eligible",
      message: eligibilityProblemCopy[reason],
      nextStep: "Check your enrollment details or look for another posting.",
      href: "/student/profile",
      actionLabel: "Open profile",
    })
  );

  if (input.freeSlots < 1) {
    blocked.push(
      blockedProblemOf({
        code: "no_slots",
        message: "The posting holds no free slot.",
        nextStep: "Look for another open posting.",
        href: "/student/postings",
        actionLabel: "Explore internships",
      })
    );
  }

  return blocked;
};

const documentWarningsFor = (documents: StudentDocumentLibrary) => {
  const warnings: StudentDocumentBlocker[] = [];

  if (documents.resumes.length === 0) {
    warnings.push(
      blockedProblemOf({
        code: "missing_resume",
        message: "You have no résumé on file yet.",
        nextStep: "Upload a PDF résumé in step 2 or from your documents.",
        href: "/student/documents",
        actionLabel: "Open documents",
      })
    );
  }

  if (documents.endorsements.length === 0) {
    warnings.push(
      blockedProblemOf({
        code: "missing_endorsement",
        message: "You have no adviser-signed endorsement letter on file yet.",
        nextStep:
          "Upload a PDF, JPG or PNG endorsement letter in step 2 or from your documents.",
        href: "/student/documents",
        actionLabel: "Open documents",
      })
    );
  }

  return warnings;
};

const postingFactsFor = (posting: StudentPostingFacts) =>
  ({
    allowanceCentavos:
      posting.allowanceCentavos === null
        ? null
        : Number(posting.allowanceCentavos),
    allowanceContext: allowanceContextFor(posting),
    companyIndustry: posting.company.industry,
    companyName: posting.company.registeredName,
    companySlug: posting.company.slug,
    deadline: dateOnly(posting.deadline) ?? "",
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

export const toStudentApplyContext = (input: {
  activeEnrollment: EnrollmentRecord | null;
  documents: StudentDocumentLibrary;
  existingApplication: { slug: string } | null;
  freeSlots: number;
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
        ...postingBlockersFor(posting, input.now),
        ...applicationBlockersFor({
          existingApplication: input.existingApplication,
          hasPlacement: placement !== null,
          posting,
          priorAttempt: input.priorAttempt,
        }),
        ...eligibilityBlockersFor({
          activeEnrollment: input.activeEnrollment,
          freeSlots: input.freeSlots,
          posting,
        }),
      ];

      const warnings = documentWarningsFor(input.documents);

      return Result.succeed({
        applicant: applicantFor({
          allSkills,
          matchedSkills,
          program: enrollmentProgramFor(enrollment),
          profile: input.profile,
          user: input.user,
        }),
        blocked,
        defaultEndorsementId: input.documents.endorsements[0]?.id ?? null,
        defaultResumeId: defaultResumeIdFor(input.documents),
        documents: input.documents,
        existingApplicationSlug: input.existingApplication?.slug ?? null,
        posting: postingFactsFor(posting),
        warnings,
      } satisfies StudentApplyContext);
    }
  );
};

export const toStudentOfferDetail = (
  offerInput: StudentOfferRecord,
  preview: StudentOfferDetail["preview"]
) =>
  Result.flatMap(
    decodeRowResult(studentOfferRecordSchema, offerInput),
    (offer) => {
      const { posting } = offer.application;
      const responsibilities = posting.responsibilities?.trim();

      return Result.map(
        toOfferRow(offer),
        (offerRow) =>
          ({
            ...offerRow,
            applicationHref: `/student/applications/${offer.application.slug}`,
            description: posting.description,
            duties:
              responsibilities === undefined || responsibilities.length === 0
                ? posting.description
                : responsibilities,
            preferredSkills: posting.postingSkills
              .filter((row) => row.skillType === "preferred")
              .map((row) => row.skill.name),
            preview,
            programLabel: postingProgramLabelFor(posting),
            qualifications: posting.qualifications,
            requiredSkills: posting.postingSkills
              .filter((row) => row.skillType === "required")
              .map((row) => row.skill.name),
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
