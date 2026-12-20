import type { Prisma } from "@catalyst-v2/db/generated";
import {
  applicationConflictError,
  applicationNotFoundError,
  applicationValidationError,
} from "@core/modules/applications/application/application-errors";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";

import type {
  StudentApplicationDetail,
  StudentPlacementConfirmation,
  StudentApplicationEvent,
  StudentApplicationListItem,
  StudentApplicationStatus,
  StudentApplyContext,
  StudentApplyPosting,
  StudentDocumentBlocker,
  StudentDocumentLibrary,
  StudentDocumentRef,
  StudentInterviewSummary,
  StudentOfferDetail,
  StudentOfferRow,
  StudentReapplyState,
  StudentSubmittedDocument,
} from "../domain/application";
import {
  consentText,
  sharingAcknowledgmentText,
} from "../domain/application-policy";
import { buildOfferPreview } from "./student-offer-actions";
import {
  activeEnrollmentFor,
  dateOnly,
  eligibilityProblemsForEnrollment,
  freeSlotsForPosting,
  latestEnrollmentFor,
  metadataOf,
  nestedRecord,
  numberField,
  ongoingApplicationStatuses,
  ongoingPlacementFor,
  philippineDeadlineEndMs,
  slugOrIdWhere,
  stringField,
  studentApplicationSelect,
  studentOfferWithPostingSelect,
  studentPostingSelect,
  withdrawableApplicationStatuses,
} from "./student-shared";
import type {
  StudentApplicationRecord,
  StudentOfferRecord,
  StudentPostingRecord,
  TransactionClient,
} from "./student-shared";

interface AuditWithActor {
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

const studentIdOf = (actor: Actor) => {
  if (actor.role !== "student") {
    throw applicationNotFoundError("student_record_scope");
  }

  const studentId = toBigIntId(actor.userId);

  if (studentId === null) {
    throw applicationNotFoundError("student_record_scope");
  }

  return studentId;
};

const auditSelect = {
  action: true,
  actor: { select: { name: true } },
  actorId: true,
  actorRole: true,
  createdAt: true,
  entitySlug: true,
  id: true,
  newValues: true,
  reason: true,
} as const;

const listUploadAuditTypes = async (
  client: TransactionClient,
  files: { id: bigint; slug: string }[]
) => {
  if (files.length === 0) {
    return new Map<string, string>();
  }

  const audits = await client.auditLog.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { entityId: true, entitySlug: true, newValues: true },
    where: {
      action: "document.upload",
      entityType: "file",
      OR: [
        { entityId: { in: files.map((file) => file.id) } },
        { entitySlug: { in: files.map((file) => file.slug) } },
      ],
    },
  });

  const byId = new Map(files.map((file) => [String(file.id), file.slug]));
  const types = new Map<string, string>();

  for (const audit of audits) {
    const slug =
      audit.entitySlug ??
      (audit.entityId === null
        ? null
        : (byId.get(String(audit.entityId)) ?? null));

    const type = stringField(metadataOf(audit.newValues), "type");

    if (slug !== null && type !== null) {
      types.set(slug, type);
    }
  }

  return types;
};

export const loadStudentDocuments = async (
  client: TransactionClient,
  actor: Actor
): Promise<StudentDocumentLibrary> => {
  const studentId = studentIdOf(actor);

  const profile = await client.studentProfile.findUnique({
    select: { resumeFileId: true },
    where: { userId: studentId },
  });

  const files = await client.file.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      id: true,
      originalFilename: true,
      scanStatus: true,
      sizeBytes: true,
      slug: true,
      uploadedById: true,
    },
    where: { uploadedById: studentId },
  });

  const types = await listUploadAuditTypes(client, files);
  const usable = files.filter((file) => file.scanStatus !== "infected");
  const profileResumeId = profile?.resumeFileId ?? null;

  const refOf = (
    file: (typeof usable)[number],
    type: "resume" | "endorsement_letter"
  ): StudentDocumentRef => ({
    fileName: file.originalFilename,
    id: file.slug,
    isProfileResume:
      type === "resume" &&
      profileResumeId !== null &&
      file.id === profileResumeId,
    sizeBytes: Number(file.sizeBytes),
    type,
    uploadedAt: file.createdAt.toISOString(),
  });

  const resumes = usable
    .filter(
      (file) =>
        (profileResumeId !== null && file.id === profileResumeId) ||
        types.get(file.slug) === "resume"
    )
    .map((file) => refOf(file, "resume"))
    .toSorted((left, right) => {
      if (left.isProfileResume !== right.isProfileResume) {
        return left.isProfileResume ? -1 : 1;
      }

      return right.uploadedAt.localeCompare(left.uploadedAt);
    });

  const endorsements = usable
    .filter((file) => types.get(file.slug) === "endorsement_letter")
    .map((file) => refOf(file, "endorsement_letter"));

  return { endorsements, resumes };
};

const allowanceContextFor = (posting: StudentPostingRecord) =>
  [
    posting.description,
    posting.responsibilities ?? "",
    posting.qualifications ?? "",
    posting.schedule ?? "",
  ]
    .filter((part) => part.trim().length > 0)
    .join(" ");

const postingVisibleFor = async (
  client: TransactionClient,
  posting: StudentPostingRecord,
  now: Date,
  exact: boolean,
  excludeOfferId?: bigint
) => {
  const cheap =
    posting.status === "published" &&
    posting.archivedAt === null &&
    posting.company.status === "verified" &&
    posting.company.archivedAt === null &&
    posting.company.suspendedAt === null &&
    philippineDeadlineEndMs(posting.deadline) >= now.getTime();

  if (!cheap) {
    return false;
  }

  if (!exact) {
    return true;
  }

  return (await freeSlotsForPosting(client, posting, now, excludeOfferId)) >= 1;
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
    .toSorted((left, right) => {
      const time = left.createdAt.getTime() - right.createdAt.getTime();

      if (time !== 0) {
        return time;
      }

      return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
    });

const buildInterviewSummary = (
  rows: AuditWithActor[]
): StudentInterviewSummary | null => {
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

  const interviewRow = ordered[latestInterviewIndex]!;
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
  };
};

const nextActorFor = (input: {
  dbStatus: StudentApplicationStatus;
  interview: StudentInterviewSummary | null;
}) => {
  if (input.dbStatus === "offered") {
    return "You — respond to the offer";
  }

  switch (input.dbStatus) {
    case "offer_accepted": {
      return "School — prepare clearance";
    }

    case "offer_declined":
    case "expired": {
      return "Employer — another offer may follow";
    }

    case "rejected":
    case "withdrawn":
    case "closed": {
      return "No further action";
    }

    default: {
      break;
    }
  }

  if (input.interview !== null && input.interview.pendingReschedule) {
    return "Employer — review the reschedule request";
  }

  if (
    input.interview !== null &&
    !input.interview.confirmed &&
    withdrawableApplicationStatuses.includes(input.dbStatus)
  ) {
    return "You — confirm interview attendance";
  }

  if (
    input.interview !== null &&
    input.interview.confirmed &&
    (input.dbStatus === "submitted" ||
      input.dbStatus === "under_review" ||
      input.dbStatus === "shortlisted")
  ) {
    return "Employer — interview";
  }

  switch (input.dbStatus) {
    case "submitted":
    case "under_review": {
      return "Employer — review";
    }

    case "shortlisted": {
      return "Employer — next step";
    }

    default: {
      return "No further action";
    }
  }
};

const reapplyStateFor = async (
  client: TransactionClient,
  input: {
    enrollment: Awaited<ReturnType<typeof activeEnrollmentFor>>;
    now: Date;
    placement: Awaited<ReturnType<typeof ongoingPlacementFor>>;
    record: StudentApplicationRecord;
    studentId: bigint;
  }
): Promise<StudentReapplyState> => {
  const denied = (reason: string): StudentReapplyState => ({
    allowed: false,
    href: null,
    label: "Reapply",
    reason,
  });

  if (
    input.record.status !== "rejected" &&
    input.record.status !== "withdrawn"
  ) {
    return denied("");
  }

  const { posting } = input.record;

  if (posting.archivedAt !== null || posting.status !== "published") {
    return denied("The posting is closed.");
  }

  if (
    posting.company.status !== "verified" ||
    posting.company.archivedAt !== null ||
    posting.company.suspendedAt !== null
  ) {
    return denied("The company cannot accept applications right now.");
  }

  if (philippineDeadlineEndMs(posting.deadline) < input.now.getTime()) {
    return denied("The application deadline passed.");
  }

  if (!posting.allowReapply) {
    return denied(
      "This employer does not accept reapplication after a rejected or withdrawn attempt."
    );
  }

  if (input.placement !== null) {
    return denied("You already hold an ongoing placement.");
  }

  const problems = eligibilityProblemsForEnrollment({
    enrollment: input.enrollment,
    hasPlacement: false,
    posting,
  });

  const [firstProblem] = problems;

  if (firstProblem !== undefined) {
    return denied(firstProblem);
  }

  const existing = await client.application.findFirst({
    select: { id: true },
    where: {
      postingId: posting.id,
      status: { in: ongoingApplicationStatuses },
      studentId: input.studentId,
    },
  });

  if (existing !== null) {
    return denied("You already have an ongoing application for this posting.");
  }

  const freeSlots = await freeSlotsForPosting(client, posting, input.now);

  if (freeSlots < 1) {
    return denied("The posting holds no free slot.");
  }

  return {
    allowed: true,
    href: `/student/postings/${posting.slug}/apply`,
    label: "Apply again",
    reason: "You may submit a new application for this posting.",
  };
};

const toListBase = async (
  client: TransactionClient,
  record: StudentApplicationRecord,
  interviews: Map<string, StudentInterviewSummary | null>,
  input: {
    enrollment: Awaited<ReturnType<typeof activeEnrollmentFor>>;
    now: Date;
    placement: Awaited<ReturnType<typeof ongoingPlacementFor>>;
    studentId: bigint;
  }
) => {
  const pendingOffer = record.offers.find(
    (offer) => offer.status === "pending"
  );

  const [latestOffer] = record.offers;
  const interview = interviews.get(record.slug) ?? null;

  const postingVisible = await postingVisibleFor(
    client,
    record.posting,
    input.now,
    false
  );

  const dbStatus = record.status;
  const pendingOfferDeadline = pendingOffer?.expiresAt?.toISOString() ?? null;

  const reapply = await reapplyStateFor(client, {
    enrollment: input.enrollment,
    now: input.now,
    placement: input.placement,
    record,
    studentId: input.studentId,
  });

  const interviewActive =
    interview !== null &&
    ["submitted", "under_review", "shortlisted", "offered"].includes(
      record.status
    );

  const nextStepAt =
    pendingOfferDeadline ??
    (interviewActive ? (interview?.scheduledAt ?? null) : null);

  const nextStepNote =
    pendingOffer === undefined
      ? interviewActive
        ? "Interview scheduled"
        : null
      : "Answer the offer";

  return {
    applicationId: record.slug,
    canWithdraw: withdrawableApplicationStatuses.includes(record.status),
    companyName: record.posting.company.registeredName,
    companySlug: record.posting.company.slug,
    interview,
    location: record.posting.location,
    nextActor: nextActorFor({
      dbStatus,
      interview,
    }),
    nextStepAt,
    nextStepNote,
    offerDeadline: pendingOfferDeadline,
    offerId: latestOffer?.slug ?? null,
    offerStatus: latestOffer?.status ?? null,
    pendingOfferId: pendingOffer?.slug ?? null,
    postingClosed: !postingVisible,
    postingSlug: record.posting.slug,
    postingTitle: record.posting.positionTitle,
    postingVisible,
    programCode:
      record.enrollment?.program.abbreviation ??
      record.posting.postingPrograms[0]?.program.abbreviation ??
      "",
    programName:
      record.enrollment?.program.name ??
      record.posting.postingPrograms[0]?.program.name ??
      "",
    reapply,
    status: dbStatus,
    submittedAt: record.appliedAt.toISOString(),
    yearLevel: record.enrollment?.yearLevel ?? 0,
  } satisfies StudentApplicationListItem;
};

const interviewsForApplications = async (
  client: TransactionClient,
  slugs: string[]
) => {
  const result = new Map<string, StudentInterviewSummary | null>();
  const filtered = slugs.filter((slug) => slug.length > 0);

  if (filtered.length === 0) {
    return result;
  }

  const rows = await client.auditLog.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: auditSelect,
    where: {
      action: {
        in: [
          "application.interview",
          "application.interview_confirm",
          "application.interview_reschedule_request",
        ],
      },
      entitySlug: { in: filtered },
      entityType: "application",
    },
  });

  const grouped = new Map<string, AuditWithActor[]>();

  for (const row of rows) {
    if (row.entitySlug === null) {
      continue;
    }

    const list = grouped.get(row.entitySlug) ?? [];

    list.push(row);
    grouped.set(row.entitySlug, list);
  }

  for (const slug of filtered) {
    result.set(slug, buildInterviewSummary(grouped.get(slug) ?? []));
  }

  return result;
};

export const loadStudentApplicationList = async (
  client: TransactionClient,
  actor: Actor
): Promise<StudentApplicationListItem[]> => {
  const studentId = studentIdOf(actor);
  const now = new Date();

  const records = await client.application.findMany({
    orderBy: { appliedAt: "desc" },
    select: studentApplicationSelect,
    where: { studentId },
  });

  const [enrollment, placement, interviews] = await Promise.all([
    activeEnrollmentFor(client, studentId),
    ongoingPlacementFor(client, studentId),
    interviewsForApplications(
      client,
      records.map((record) => record.slug)
    ),
  ]);

  return await Promise.all(
    records.map(
      async (record) =>
        await toListBase(client, record, interviews, {
          enrollment,
          now,
          placement,
          studentId,
        })
    )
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

const timelineEventFor = (
  row: AuditWithActor,
  offersBySlug: Map<string, StudentApplicationRecord["offers"][number]>
): StudentApplicationEvent | null => {
  const metadata = metadataOf(row.newValues);

  const base = {
    action: row.action,
    actorName: row.actor?.name ?? null,
    actorRole: row.actorRole ?? "system",
    occurredAt: row.createdAt.toISOString(),
    reason: row.reason,
  };

  switch (row.action) {
    case "application.submit": {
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

      return {
        ...base,
        detail: parts.length > 0 ? parts.join(" · ") : null,
        kind: "submit",
        title: "Application submitted",
      };
    }

    case "application.reapply": {
      const previousStatus = stringField(metadata, "previousStatus");

      return {
        ...base,
        detail:
          previousStatus === null
            ? "A new attempt for the same posting."
            : `A new attempt after a previous ${statusLabelForReview(previousStatus).toLowerCase()} application.`,
        kind: "reapply",
        title: "Reapplication submitted",
      };
    }

    case "application.review": {
      const to = stringField(metadata, "to") ?? "";

      return {
        ...base,
        detail: row.reason,
        kind: "review",
        title: `Application moved to ${statusLabelForReview(to)}`,
      };
    }

    case "application.interview": {
      const scheduledAt = stringField(metadata, "scheduledAt");
      const mode = interviewModeLabel(stringField(metadata, "mode"));
      const notes = stringField(metadata, "notes");
      const when = philippineDateTimeLabel(scheduledAt) ?? "a scheduled time";

      return {
        ...base,
        detail: [`${mode} interview`, when, notes].filter(Boolean).join(" · "),
        kind: "interview",
        title: "Interview scheduled",
      };
    }

    case "application.interview_confirm": {
      return {
        ...base,
        detail: "Attendance confirmed for the scheduled interview.",
        kind: "interview_confirm",
        title: "Interview attendance confirmed",
      };
    }

    case "application.interview_reschedule_request": {
      return {
        ...base,
        detail: row.reason,
        kind: "interview_reschedule",
        title: "Reschedule requested",
      };
    }

    case "application.withdraw": {
      return {
        ...base,
        detail: row.reason,
        kind: "withdraw",
        title: "Application withdrawn",
      };
    }

    case "application.closed": {
      return {
        ...base,
        detail: row.reason,
        kind: "closed",
        title: "Application closed",
      };
    }

    case "external.confirm.application_closed": {
      return {
        ...base,
        detail: row.reason,
        kind: "closed",
        title: "Application closed",
      };
    }

    case "offer.send": {
      const offer =
        row.entitySlug === null ? undefined : offersBySlug.get(row.entitySlug);

      const deadline = philippineDateTimeLabel(offer?.expiresAt ?? null);

      return {
        ...base,
        detail: deadline === null ? null : `Respond by ${deadline}.`,
        kind: "offer",
        title: "Offer sent",
      };
    }

    case "offer.decline": {
      return {
        ...base,
        detail: row.reason ?? "The offer was declined.",
        kind: "offer",
        title: "Offer declined",
      };
    }

    case "offer.expire": {
      return {
        ...base,
        detail: "The response deadline passed.",
        kind: "expire",
        title: "Offer expired",
      };
    }

    case "offer.withdraw":
    case "offer.withdrawn":
    case "external.confirm.offer_withdrawn": {
      return {
        ...base,
        detail: row.reason ?? "The employer withdrew the offer.",
        kind: "offer",
        title: "Offer withdrawn",
      };
    }

    case "offer.accept": {
      const closed = metadata?.competingApplicationsClosed;
      const offers = metadata?.competingOffersWithdrawn;
      const requests = metadata?.externalRequestsClosed;

      const counts =
        typeof closed === "number" &&
        typeof offers === "number" &&
        typeof requests === "number"
          ? `Closed ${closed} competing ${closed === 1 ? "application" : "applications"}, withdrew ${offers} ${offers === 1 ? "offer" : "offers"} and closed ${requests} external ${requests === 1 ? "request" : "requests"}.`
          : null;

      return {
        ...base,
        detail: counts,
        kind: "offer",
        title: "Offer accepted",
      };
    }

    default: {
      return null;
    }
  }
};

const stringArrayField = (
  record: Record<string, unknown> | null,
  key: string
) => {
  const value = record?.[key];

  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string");
};

const placementConfirmationFor = (
  record: StudentApplicationRecord,
  offerAudits: AuditWithActor[]
): StudentPlacementConfirmation | null => {
  if (record.placement === null) {
    return null;
  }

  const acceptRow = [...offerAudits]
    .reverse()
    .find((row) => row.action === "offer.accept");

  const metadata = metadataOf(acceptRow?.newValues);

  return {
    affectedApplications: stringArrayField(metadata, "affectedApplications"),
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
  };
};

const documentFromMetadata = (
  value: Record<string, unknown> | null,
  applicationSlug: string,
  fallbackUploadedAt: string
): StudentSubmittedDocument | null => {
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
  };
};

export const loadStudentApplicationDetail = async (
  client: TransactionClient,
  actor: Actor,
  applicationId: string
): Promise<StudentApplicationDetail> => {
  const studentId = studentIdOf(actor);
  const now = new Date();

  const record = await client.application.findFirst({
    select: studentApplicationSelect,
    where: { ...slugOrIdWhere(applicationId), studentId },
  });

  if (record === null) {
    throw applicationNotFoundError("application");
  }

  const offerSlugs = record.offers.map((offer) => offer.slug);

  const [enrollment, placement, applicationAudits, offerAudits] =
    await Promise.all([
      activeEnrollmentFor(client, studentId),
      ongoingPlacementFor(client, studentId),
      client.auditLog.findMany({
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: auditSelect,
        where: {
          OR: [
            { entitySlug: record.slug, entityType: "application" },
            { entityId: record.id, entityType: "application" },
          ],
        },
      }),
      offerSlugs.length === 0
        ? Promise.resolve([])
        : client.auditLog.findMany({
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            select: auditSelect,
            where: { entitySlug: { in: offerSlugs }, entityType: "offer" },
          }),
    ]);

  const interviews = new Map<string, StudentInterviewSummary | null>([
    [record.slug, buildInterviewSummary(applicationAudits)],
  ]);

  const base = await toListBase(client, record, interviews, {
    enrollment,
    now,
    placement,
    studentId,
  });

  const [latestOffer] = record.offers;

  const pendingOffer = record.offers.find(
    (offer) => offer.status === "pending"
  );

  const interview = interviews.get(record.slug) ?? null;

  const postingVisible = await postingVisibleFor(
    client,
    record.posting,
    now,
    true,
    pendingOffer?.id
  );

  const offersBySlug = new Map(
    record.offers.map((offer) => [offer.slug, offer] as const)
  );

  const combinedAudits = [...applicationAudits, ...offerAudits].toSorted(
    (left, right) => {
      const time = left.createdAt.getTime() - right.createdAt.getTime();

      if (time !== 0) {
        return time;
      }

      return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
    }
  );

  const timeline = combinedAudits.flatMap((row) => {
    const event = timelineEventFor(row, offersBySlug);

    return event === null ? [] : [event];
  });

  if (!timeline.some((event) => event.kind === "submit")) {
    timeline.unshift({
      action: "application.submit",
      actorName: record.student.name,
      actorRole: "student",
      detail: null,
      kind: "submit",
      occurredAt: record.appliedAt.toISOString(),
      reason: null,
      title: "Application submitted",
    });
  }

  const submitRow = [...applicationAudits]
    .reverse()
    .find((row) => row.action === "application.submit");

  const submitMeta = metadataOf(submitRow?.newValues);
  const submitDocs = nestedRecord(submitMeta, "documents");

  const resumeDoc =
    record.resumeFile === null
      ? null
      : {
          downloadHref: `/student/applications/${record.slug}/documents/${record.resumeFile.slug}`,
          fileName: record.resumeFile.originalFilename,
          id: record.resumeFile.slug,
          uploadedAt: record.resumeFile.createdAt.toISOString(),
        };

  const endorsementDoc = documentFromMetadata(
    nestedRecord(submitDocs, "endorsement"),
    record.slug,
    record.appliedAt.toISOString()
  );

  const acknowledged =
    submitMeta?.sharingAcknowledged === true ||
    submitMeta?.sharingAcknowledged === "true";

  return {
    ...base,
    acknowledgedAt: acknowledged
      ? (stringField(submitMeta, "acknowledgedAt") ??
        submitRow?.createdAt.toISOString() ??
        record.appliedAt.toISOString())
      : null,
    acknowledgmentText: acknowledged
      ? (stringField(submitMeta, "acknowledgmentText") ??
        sharingAcknowledgmentText)
      : null,
    consentAt:
      stringField(submitMeta, "consentAt") ??
      submitRow?.createdAt.toISOString() ??
      record.appliedAt.toISOString(),
    consentText: stringField(submitMeta, "consentText") ?? consentText,
    coverNote: record.coverNote ?? stringField(submitMeta, "coverNote"),
    endorsement: endorsementDoc,
    interview,
    interviewActions: {
      canConfirm:
        interview !== null &&
        !interview.confirmed &&
        !interview.pendingReschedule &&
        withdrawableApplicationStatuses.includes(record.status),
      canRequestReschedule:
        interview !== null &&
        !interview.pendingReschedule &&
        withdrawableApplicationStatuses.includes(record.status),
    },
    offer:
      latestOffer === undefined
        ? null
        : {
            deadline: (
              latestOffer.expiresAt ?? latestOffer.createdAt
            ).toISOString(),
            href: `/student/offers/${latestOffer.slug}`,
            id: latestOffer.slug,
            respondedAt: latestOffer.respondedAt?.toISOString() ?? null,
            status: latestOffer.status,
          },
    pendingOfferId: pendingOffer?.slug ?? null,
    placementConfirmation: placementConfirmationFor(record, offerAudits),
    postingClosed: !postingVisible,
    postingExpectedStartDate: dateOnly(record.posting.expectedStartDate),
    postingVisible,
    postingWorkArrangement: record.posting.workArrangement,
    rejectionReason: record.rejectionReason,
    resume: resumeDoc,
    timeline,
  };
};

const blockedProblemOf = (input: {
  actionLabel?: string;
  code: string;
  href?: string | null;
  message: string;
  nextStep: string;
}): StudentDocumentBlocker => ({
  actionLabel: input.actionLabel ?? "View details",
  code: input.code,
  href: input.href ?? null,
  message: input.message,
  nextStep: input.nextStep,
});

export const loadStudentApplyContext = async (
  client: TransactionClient,
  actor: Actor,
  postingId: string
): Promise<StudentApplyContext> => {
  const studentId = studentIdOf(actor);
  const now = new Date();

  const posting = await client.posting.findFirst({
    select: studentPostingSelect,
    where: slugOrIdWhere(postingId),
  });

  if (
    posting === null ||
    posting.archivedAt !== null ||
    posting.status !== "published" ||
    posting.company.archivedAt !== null ||
    philippineDeadlineEndMs(posting.deadline) < now.getTime()
  ) {
    throw applicationNotFoundError("posting");
  }

  const [
    user,
    profile,
    activeEnrollment,
    latestEnrollment,
    skillRows,
    placement,
    existingApplication,
    priorAttempt,
    documents,
  ] = await Promise.all([
    client.user.findUnique({
      select: {
        email: true,
        name: true,
        phoneNumber: true,
      },
      where: { id: studentId },
    }),
    client.studentProfile.findUnique({
      select: { studentId: true },
      where: { userId: studentId },
    }),
    activeEnrollmentFor(client, studentId),
    latestEnrollmentFor(client, studentId),
    client.studentSkill.findMany({
      select: { skill: { select: { name: true, slug: true } } },
      where: { skill: { archivedAt: null }, studentId },
    }),
    ongoingPlacementFor(client, studentId),
    client.application.findFirst({
      orderBy: { appliedAt: "desc" },
      select: { slug: true },
      where: {
        postingId: posting.id,
        status: { in: ongoingApplicationStatuses },
        studentId,
      },
    }),
    client.application.findFirst({
      orderBy: { appliedAt: "desc" },
      select: { slug: true, status: true },
      where: {
        postingId: posting.id,
        status: { in: ["rejected", "withdrawn"] },
        studentId,
      },
    }),
    loadStudentDocuments(client, actor),
  ]);

  const enrollment = activeEnrollment ?? latestEnrollment;

  const postingSkillSlugs = new Set(
    posting.postingSkills.map((row) => row.skill.slug)
  );

  const matchedSkills = skillRows
    .map((row) => row.skill)
    .filter((skill) => postingSkillSlugs.has(skill.slug))
    .map((skill) => skill.name);

  const allSkills = skillRows
    .map((row) => row.skill)
    .map((skill) => skill.name)
    .toSorted((left, right) => left.localeCompare(right));

  const blocked: StudentDocumentBlocker[] = [];
  const warnings: StudentDocumentBlocker[] = [];

  if (
    posting.company.status !== "verified" ||
    posting.company.suspendedAt !== null ||
    posting.company.status === "suspended"
  ) {
    blocked.push(
      blockedProblemOf({
        code: "company_unavailable",
        message:
          posting.company.suspendedAt !== null ||
          posting.company.status === "suspended"
            ? "The school suspended recruitment for this company."
            : "The company is not verified for recruitment.",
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

  if (existingApplication !== null) {
    blocked.push(
      blockedProblemOf({
        code: "already_applied",
        message: "You already have an ongoing application for this posting.",
        nextStep:
          "Track the existing application instead of submitting another.",
        href: `/student/applications/${existingApplication.slug}`,
        actionLabel: "View application",
      })
    );
  }

  if (priorAttempt !== null && !posting.allowReapply) {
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

  if (placement !== null) {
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

  blocked.push(
    ...eligibilityProblemsForEnrollment({
      enrollment: activeEnrollment,
      hasPlacement: false,
      posting,
    }).map((message) =>
      blockedProblemOf({
        code: "not_eligible",
        message,
        nextStep: "Check your enrollment details or look for another posting.",
        href: "/student/profile",
        actionLabel: "Open profile",
      })
    )
  );

  const freeSlots = await freeSlotsForPosting(client, posting, now);

  if (freeSlots < 1) {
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

  const programLabel = posting.eligibleAllPrograms
    ? "All programs"
    : posting.postingPrograms.length > 0
      ? posting.postingPrograms
          .map((row) => row.program.abbreviation)
          .join(", ")
      : "Not stated";

  const postingFacts: StudentApplyPosting = {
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
    programLabel,
    qualifications: posting.qualifications,
    responsibilities: posting.responsibilities,
    schedule: posting.schedule,
    slug: posting.slug,
    title: posting.positionTitle,
    workArrangement: posting.workArrangement,
  };

  return {
    applicant: {
      email: user?.email ?? "",
      fullName: user?.name ?? "",
      phone: user?.phoneNumber ?? null,
      programAbbreviation: enrollment?.program.abbreviation ?? "Not enrolled",
      programName: enrollment?.program.name ?? "No active program",
      relevantSkills:
        matchedSkills.length > 0 ? matchedSkills : allSkills.slice(0, 8),
      sectionName: enrollment?.section?.generatedName ?? null,
      studentId: profile?.studentId ?? null,
      yearLevel: enrollment?.yearLevel ?? 0,
    },
    blocked,
    defaultEndorsementId: documents.endorsements[0]?.id ?? null,
    defaultResumeId:
      documents.resumes.find((document) => document.isProfileResume)?.id ??
      documents.resumes[0]?.id ??
      null,
    documents,
    existingApplicationSlug: existingApplication?.slug ?? null,
    posting: postingFacts,
    warnings,
  };
};

export const loadStudentApplicationDocument = async (
  client: TransactionClient,
  actor: Actor,
  input: { applicationId: string; documentId: string }
) => {
  const studentId = studentIdOf(actor);

  const record = await client.application.findFirst({
    select: {
      id: true,
      resumeFile: { select: { slug: true } },
      slug: true,
      studentId: true,
    },
    where: { ...slugOrIdWhere(input.applicationId), studentId },
  });

  if (record === null) {
    throw applicationNotFoundError("document");
  }

  const submitRow = await client.auditLog.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { newValues: true },
    where: {
      action: "application.submit",
      entitySlug: record.slug,
      entityType: "application",
    },
  });

  const docs = nestedRecord(metadataOf(submitRow?.newValues), "documents");
  const allowed = new Set<string>();

  if (record.resumeFile !== null) {
    allowed.add(record.resumeFile.slug);
  }

  for (const value of [
    nestedRecord(docs, "resume"),
    nestedRecord(docs, "endorsement"),
  ]) {
    const slug = stringField(value, "slug") ?? stringField(value, "id");

    if (slug !== null) {
      allowed.add(slug);
    }
  }

  if (!allowed.has(input.documentId)) {
    throw applicationNotFoundError("document");
  }

  const file = await client.file.findUnique({
    select: {
      mimeType: true,
      originalFilename: true,
      scanStatus: true,
      storageKey: true,
    },
    where: { slug: input.documentId },
  });

  if (file === null) {
    throw applicationNotFoundError("document");
  }

  if (file.scanStatus === "infected") {
    throw applicationConflictError("file_not_ready_for_download");
  }

  return {
    fileName: file.originalFilename,
    mimeType: file.mimeType,
    storageKey: file.storageKey,
  };
};

const toOfferRow = (offer: StudentOfferRecord): StudentOfferRow => {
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
  };
};

export const loadStudentOffers = async (
  client: TransactionClient,
  actor: Actor
): Promise<StudentOfferRow[]> => {
  const studentId = studentIdOf(actor);

  const offers = await client.offer.findMany({
    select: studentOfferWithPostingSelect,
    where: { application: { studentId } },
  });

  const rows = offers.map(toOfferRow);

  return rows.toSorted((left, right) => {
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
};

export const loadStudentOfferDetail = async (
  client: TransactionClient,
  actor: Actor,
  offerId: string
): Promise<StudentOfferDetail> => {
  const studentId = studentIdOf(actor);

  const offer = await client.offer.findFirst({
    select: studentOfferWithPostingSelect,
    where: slugOrIdWhere(offerId),
  });

  if (offer === null || offer.application.studentId !== studentId) {
    throw applicationNotFoundError("offer");
  }

  const { posting } = offer.application;
  const now = new Date();
  const preview = await buildOfferPreview(client, offer, studentId, now);

  const programLabel = posting.eligibleAllPrograms
    ? "All programs"
    : posting.postingPrograms
        .map((row) => row.program.abbreviation)
        .join(", ") || "Not stated";

  const requiredSkills = posting.postingSkills
    .filter((row) => row.skillType === "required")
    .map((row) => row.skill.name);

  const preferredSkills = posting.postingSkills
    .filter((row) => row.skillType === "preferred")
    .map((row) => row.skill.name);

  return {
    ...toOfferRow(offer),
    applicationHref: `/student/applications/${offer.application.slug}`,
    description: posting.description,
    duties: posting.responsibilities?.trim() || posting.description,
    preferredSkills,
    preview,
    programLabel,
    qualifications: posting.qualifications,
    requiredSkills,
  };
};

export const loadOfferComparison = async (
  client: TransactionClient,
  actor: Actor,
  offerIds: string[]
): Promise<StudentOfferRow[]> => {
  const studentId = studentIdOf(actor);

  if (offerIds.length > 3) {
    throw applicationValidationError("offer_compare_limit");
  }

  const unique = [...new Set(offerIds)];

  if (unique.length === 0) {
    return [];
  }

  const offers = await client.offer.findMany({
    select: studentOfferWithPostingSelect,
    where: { application: { studentId } },
  });

  const byRef = new Map<string, StudentOfferRecord>();

  for (const offer of offers) {
    byRef.set(offer.slug, offer);
    byRef.set(String(offer.id), offer);
  }

  const selected: StudentOfferRow[] = [];

  for (const ref of unique) {
    const offer = byRef.get(ref);

    if (offer === undefined) {
      throw applicationValidationError("offer_compare_unavailable");
    }

    selected.push(toOfferRow(offer));
  }

  return selected;
};
