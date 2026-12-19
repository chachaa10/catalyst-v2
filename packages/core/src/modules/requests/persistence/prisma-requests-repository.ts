import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { ThreadSubjectType } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type {
  CreateAccountCorrectionInput,
  CreateAccountCorrectionResult,
  CreateConcernInput,
  CreateConcernResult,
  CreatePlacementRequestInput,
  CreatePlacementRequestResult,
  PlacementContextRecord,
  RequestsRepositoryContract,
  WithdrawRepositoryResult,
} from "@core/modules/requests/application/ports/requests-repository";
import { canWithdrawRequest, concernContactsFromSetting, correctionChangesOf, isPlacementChangeType, placementChangeTypeLabelOf, placementEligibleTypesForStatus, placementEligibilityNoteForStatus, placementPreviousSnapshotOf, placementProposedChangesOf, previewText, privacyRequestTypeLabelOf, requestStatusGroupOf, requestStatusLabelOf, stringRecordOf } from '@core/modules/requests/domain/requests';
import type { AccountCorrectionDetail, ConcernDetail, ConcernUrgentContact, CorrectionPrefill, NewRequestOptions, PlacementRequestContext, PlacementRequestDetail, RequestCompanyOption, RequestDetailResolution, RequestListRow, RequestThreadLink } from '@core/modules/requests/domain/requests';
import {
  AppError,
  conflictError as appConflictError,
  databaseError,
  notFoundError as appNotFoundError,
  validationError as appValidationError,
} from "@core/shared/errors";
import { toBigIntId } from "@core/shared/keys";
import { Effect } from "effect";

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

type ThreadClient = Pick<Database, "communicationThread">;

const ongoingPlacementStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
] as const;

const urgentContactKeys = [
  "concern.urgent_contacts",
  "safety.urgent_contacts",
  "support.urgent_contacts",
  "contact.urgent",
];

const failWith = (error: AppError) =>
  new Error(error.message, { cause: error });

const asAppError = (cause: unknown, fallback: string) => {
  if (cause instanceof Error && cause.cause instanceof AppError) {
    return cause.cause;
  }

  if (cause instanceof AppError) {
    return cause;
  }

  const detail = cause instanceof Error ? cause.message : "";

  return databaseError(detail.length > 0 ? `${fallback} ${detail}` : fallback);
};

const requireBigInt = (value: string, message: string) => {
  const parsed = toBigIntId(value);

  if (parsed === null) {
    throw failWith(appValidationError(message));
  }

  return parsed;
};

const iso = (value: Date) => value.toISOString();

const isoOrNull = (value: Date | null) =>
  value === null ? null : value.toISOString();

const dateOnlyOrNull = (value: Date | null) =>
  value === null ? null : value.toISOString().slice(0, 10);

const staffParticipantRole = (
  role: string
): "admin" | "adviser" | "company_manager" | "employer" | "reviewer" => {
  if (role === "adviser") {
    return "adviser";
  }

  if (role === "admin") {
    return "admin";
  }

  if (role === "company_manager") {
    return "company_manager";
  }

  if (role === "employer") {
    return "employer";
  }

  return "reviewer";
};

const findThreadLink = async (
  client: ThreadClient,
  input: {
    actorId: bigint;
    subjectId: bigint;
    subjectType: ThreadSubjectType;
  }
): Promise<RequestThreadLink | null> => {
  const thread = await client.communicationThread.findFirst({
    orderBy: { createdAt: "asc" },
    select: { slug: true, status: true },
    where: {
      subjectId: input.subjectId,
      subjectType: input.subjectType,
      threadParticipants: { some: { userId: input.actorId } },
    },
  });

  return thread === null ? null : { slug: thread.slug, status: thread.status };
};

const threadLinksFor = async (
  db: Database,
  actorId: bigint,
  keys: readonly { subjectId: bigint; subjectType: ThreadSubjectType }[]
) => {
  const links = new Map<string, RequestThreadLink>();

  if (keys.length === 0) {
    return links;
  }

  const threads = await db.communicationThread.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      slug: true,
      status: true,
      subjectId: true,
      subjectType: true,
    },
    where: {
      OR: keys.map((key) => ({
        subjectId: key.subjectId,
        subjectType: key.subjectType,
      })),
      threadParticipants: { some: { userId: actorId } },
    },
  });

  for (const thread of threads) {
    const key = `${thread.subjectType}:${String(thread.subjectId)}`;

    if (!links.has(key)) {
      links.set(key, { slug: thread.slug, status: thread.status });
    }
  }

  return links;
};

const createThreadForSubject = async (
  tx: TransactionClient,
  input: {
    actorId: bigint;
    actorRole: string;
    audienceId: bigint;
    audienceRole: string;
    now: Date;
    subjectId: bigint;
    subjectSlug: string;
    subjectType: ThreadSubjectType;
    title: string;
  }
) => {
  const thread = await tx.communicationThread.create({
    data: {
      createdById: input.actorId,
      slug: `inbox-${randomUUID()}`,
      status: "open",
      subjectId: input.subjectId,
      subjectSlug: input.subjectSlug,
      subjectType: input.subjectType,
      threadParticipants: {
        create: [
          {
            lastReadAt: input.now,
            participantRole: "student",
            userId: input.actorId,
          },
          {
            lastReadAt: null,
            participantRole: staffParticipantRole(input.audienceRole),
            userId: input.audienceId,
          },
        ],
      },
      title: input.title,
    },
    select: { slug: true },
  });

  await appendAuditRow(tx, {
    action: "inbox.thread.start",
    actorId: String(input.actorId),
    actorRole: input.actorRole,
    metadata: {
      subjectSlug: input.subjectSlug,
      subjectType: input.subjectType,
    },
    outcome: "done",
    targetId: thread.slug,
    targetType: "communication_thread",
  });

  return thread.slug;
};

const officeForAdviser = (adviserName: string | null) => {
  const name = adviserName?.trim() ?? "";

  return name.length > 0 ? `Adviser · ${name}` : "OJT office";
};

const prefillOfUser = (user: {
  birthday: Date | null;
  email: string;
  extensionName: string | null;
  gender: string | null;
  givenName: string;
  middleName: string | null;
  studentProfile: { studentId: string } | null;
  surname: string;
}): CorrectionPrefill | null => {
  if (user.studentProfile === null) {
    return null;
  }

  return {
    birthday: dateOnlyOrNull(user.birthday) ?? "",
    email: user.email,
    extensionName: user.extensionName ?? "",
    gender: user.gender ?? "",
    givenName: user.givenName,
    middleName: user.middleName ?? "",
    studentId: user.studentProfile.studentId,
    surname: user.surname,
  };
};

const readUrgentContacts = async (db: Database) => {
  const settings = await db.systemSetting.findMany({
    select: { settingValue: true },
    where: { settingKey: { in: urgentContactKeys } },
  });

  const contacts: ConcernUrgentContact[] = [];
  const seen = new Set<string>();

  for (const setting of settings) {
    for (const contact of concernContactsFromSetting(setting.settingValue)) {
      const key = `${contact.label}|${contact.contact}`;

      if (seen.has(key)) {
        continue;
      }

      seen.add(key);
      contacts.push(contact);
    }
  }

  return contacts.slice(0, 6);
};

const listOwnRequestRows = async (
  db: Database,
  actorId: string
): Promise<RequestListRow[]> => {
  const actorBig = toBigIntId(actorId);

  if (actorBig === null) {
    return [];
  }

  const [placementRows, correctionRows, privacyRows, complaintRows] =
    await Promise.all([
      db.placementChangeRequest.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          createdAt: true,
          id: true,
          placement: {
            select: {
              adviser: { select: { name: true } },
              company: { select: { registeredName: true } },
              positionTitle: true,
            },
          },
          requestType: true,
          slug: true,
          status: true,
        },
        where: { placement: { studentId: actorBig } },
      }),
      db.accountCorrectionRequest.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          createdAt: true,
          id: true,
          previousValues: true,
          proposedChanges: true,
          slug: true,
          status: true,
        },
        where: {
          OR: [{ requesterId: actorBig }, { targetUserId: actorBig }],
        },
      }),
      db.privacyRequest.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          createdAt: true,
          description: true,
          id: true,
          requestType: true,
          slug: true,
          status: true,
        },
        where: { requesterId: actorBig },
      }),
      db.companyComplaint.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          company: { select: { registeredName: true } },
          createdAt: true,
          id: true,
          slug: true,
          status: true,
          subject: true,
        },
        where: { complainantId: actorBig },
      }),
    ]);

  const threadKeys: { subjectId: bigint; subjectType: ThreadSubjectType }[] = [
    ...placementRows.map((row) => ({
      subjectId: row.id,
      subjectType: "placement_request" as const,
    })),
    ...correctionRows.map((row) => ({
      subjectId: row.id,
      subjectType: "account_correction" as const,
    })),
    ...complaintRows.map((row) => ({
      subjectId: row.id,
      subjectType: "company_complaint" as const,
    })),
  ];

  const threads = await threadLinksFor(db, actorBig, threadKeys);
  const rows: RequestListRow[] = [];

  for (const row of placementRows) {
    const statusGroup = requestStatusGroupOf("placement_change", row.status);
    const typeLabel = placementChangeTypeLabelOf(row.requestType);
    const adviserName = row.placement.adviser?.name ?? null;

    rows.push({
      contextLabel: `${row.placement.company.registeredName} · ${row.placement.positionTitle}`,
      createdAt: iso(row.createdAt),
      detailHref: `/student/requests/${encodeURIComponent(row.slug)}`,
      id: row.slug,
      isOpen: statusGroup === "open",
      kind: "placement_change",
      office: officeForAdviser(adviserName),
      reference: row.slug,
      status: row.status,
      statusGroup,
      statusLabel: requestStatusLabelOf("placement_change", row.status),
      thread: threads.get(`placement_request:${String(row.id)}`) ?? null,
      title: `${typeLabel} request`,
      typeLabel,
    });
  }

  for (const row of correctionRows) {
    const statusGroup = requestStatusGroupOf("account_correction", row.status);
    const previous = stringRecordOf(row.previousValues);
    const proposed = stringRecordOf(row.proposedChanges) ?? {};
    const changes = correctionChangesOf(previous, proposed);
    const labels = changes.map((change) => change.label);
    const first = changes[0];

    rows.push({
      contextLabel:
        first === undefined
          ? "Account record correction"
          : `${first.label}: ${first.previous ?? "Not set"} → ${first.proposed ?? "Not set"}`,
      createdAt: iso(row.createdAt),
      detailHref: `/student/requests/${encodeURIComponent(row.slug)}`,
      id: row.slug,
      isOpen: statusGroup === "open",
      kind: "account_correction",
      office: "Admin",
      reference: row.slug,
      status: row.status,
      statusGroup,
      statusLabel: requestStatusLabelOf("account_correction", row.status),
      thread: threads.get(`account_correction:${String(row.id)}`) ?? null,
      title:
        labels.length > 0
          ? `${labels.join(", ")} correction`
          : "Account correction",
      typeLabel: "Account correction",
    });
  }

  for (const row of privacyRows) {
    const statusGroup = requestStatusGroupOf("privacy", row.status);
    const typeLabel = privacyRequestTypeLabelOf(row.requestType);

    rows.push({
      contextLabel:
        previewText(row.description, 90) || "Restricted privacy request",
      createdAt: iso(row.createdAt),
      detailHref: "/student/data-requests",
      id: row.slug,
      isOpen: statusGroup === "open",
      kind: "privacy",
      office: "Data Protection / Admin",
      reference: row.slug,
      status: row.status,
      statusGroup,
      statusLabel: requestStatusLabelOf("privacy", row.status),
      thread: null,
      title: `${typeLabel} privacy request`,
      typeLabel,
    });
  }

  for (const row of complaintRows) {
    const statusGroup = requestStatusGroupOf("concern", row.status);

    rows.push({
      contextLabel: row.company.registeredName,
      createdAt: iso(row.createdAt),
      detailHref: `/student/concerns/${encodeURIComponent(row.slug)}`,
      id: row.slug,
      isOpen: statusGroup === "open",
      kind: "concern",
      office: "Company Manager",
      reference: row.slug,
      status: row.status,
      statusGroup,
      statusLabel: requestStatusLabelOf("concern", row.status),
      thread: threads.get(`company_complaint:${String(row.id)}`) ?? null,
      title: row.subject,
      typeLabel: "Confidential concern",
    });
  }

  rows.sort((left, right) => right.createdAt.localeCompare(left.createdAt));

  return rows;
};

const readDetailImpl = async (
  db: Database,
  input: { actorId: string; slug: string }
): Promise<RequestDetailResolution | null> => {
  const actorBig = toBigIntId(input.actorId);

  if (actorBig === null) {
    return null;
  }

  const placementRequest = await db.placementChangeRequest.findFirst({
    select: {
      createdAt: true,
      decidedAt: true,
      id: true,
      placement: {
        select: {
          adviser: { select: { name: true } },
          company: { select: { registeredName: true } },
          officialCompletionDate: true,
          officialStartDate: true,
          positionTitle: true,
          requiredHoursSnapshot: true,
          schedule: true,
          status: true,
          timeRecords: {
            select: { renderedMinutes: true },
            where: { status: "approved" },
          },
        },
      },
      previousValues: true,
      proposedChanges: true,
      reason: true,
      requestType: true,
      reviewReason: true,
      slug: true,
      status: true,
    },
    where: { placement: { studentId: actorBig }, slug: input.slug },
  });

  if (placementRequest !== null) {
    const requestType = isPlacementChangeType(placementRequest.requestType)
      ? placementRequest.requestType
      : "detail_correction";

    const adviserName = placementRequest.placement.adviser?.name ?? null;

    const statusGroup = requestStatusGroupOf(
      "placement_change",
      placementRequest.status
    );

    const thread = await findThreadLink(db, {
      actorId: actorBig,
      subjectId: placementRequest.id,
      subjectType: "placement_request",
    });

    const detail: PlacementRequestDetail = {
      canWithdraw: canWithdrawRequest(
        "placement_change",
        placementRequest.status
      ),
      createdAt: iso(placementRequest.createdAt),
      decidedAt: isoOrNull(placementRequest.decidedAt),
      kind: "placement_change",
      office: officeForAdviser(adviserName),
      placement: {
        adviserName,
        approvedMinutes: placementRequest.placement.timeRecords.reduce(
          (total, record) => total + (record.renderedMinutes ?? 0),
          0
        ),
        companyName: placementRequest.placement.company.registeredName,
        officialCompletionDate: dateOnlyOrNull(
          placementRequest.placement.officialCompletionDate
        ),
        officialStartDate: dateOnlyOrNull(
          placementRequest.placement.officialStartDate
        ),
        positionTitle: placementRequest.placement.positionTitle,
        requiredMinutes: placementRequest.placement.requiredHoursSnapshot * 60,
        schedule: placementRequest.placement.schedule,
        status: placementRequest.placement.status,
      },
      previous: placementPreviousSnapshotOf(placementRequest.previousValues),
      proposed: placementProposedChangesOf(placementRequest.proposedChanges),
      reason: placementRequest.reason,
      requestType,
      reviewReason: placementRequest.reviewReason,
      slug: placementRequest.slug,
      status: placementRequest.status,
      statusGroup,
      statusLabel: requestStatusLabelOf(
        "placement_change",
        placementRequest.status
      ),
      thread,
      typeLabel: placementChangeTypeLabelOf(requestType),
    };

    return { kind: "detail", value: detail };
  }

  const correction = await db.accountCorrectionRequest.findFirst({
    select: {
      createdAt: true,
      evidenceFile: {
        select: {
          mimeType: true,
          originalFilename: true,
          sizeBytes: true,
          slug: true,
        },
      },
      id: true,
      previousValues: true,
      proposedChanges: true,
      reason: true,
      reviewReason: true,
      reviewedAt: true,
      slug: true,
      status: true,
    },
    where: {
      OR: [{ requesterId: actorBig }, { targetUserId: actorBig }],
      slug: input.slug,
    },
  });

  if (correction !== null) {
    const statusGroup = requestStatusGroupOf(
      "account_correction",
      correction.status
    );

    const previous = stringRecordOf(correction.previousValues);
    const proposed = stringRecordOf(correction.proposedChanges) ?? {};

    const thread = await findThreadLink(db, {
      actorId: actorBig,
      subjectId: correction.id,
      subjectType: "account_correction",
    });

    const detail: AccountCorrectionDetail = {
      canWithdraw: canWithdrawRequest("account_correction", correction.status),
      changes: correctionChangesOf(previous, proposed),
      createdAt: iso(correction.createdAt),
      decidedAt: isoOrNull(correction.reviewedAt),
      evidence:
        correction.evidenceFile === null
          ? null
          : {
              fileName: correction.evidenceFile.originalFilename,
              href: `/student/files/${encodeURIComponent(correction.evidenceFile.slug)}`,
              mimeType: correction.evidenceFile.mimeType,
              sizeBytes: Number(correction.evidenceFile.sizeBytes),
            },
      kind: "account_correction",
      office: "Admin",
      reason: correction.reason,
      reviewReason: correction.reviewReason,
      slug: correction.slug,
      status: correction.status,
      statusGroup,
      statusLabel: requestStatusLabelOf(
        "account_correction",
        correction.status
      ),
      thread,
      typeLabel: "Account correction",
    };

    return { kind: "detail", value: detail };
  }

  const privacy = await db.privacyRequest.findFirst({
    select: { slug: true },
    where: { requesterId: actorBig, slug: input.slug },
  });

  if (privacy !== null) {
    return { kind: "privacy", slug: privacy.slug };
  }

  const complaint = await db.companyComplaint.findFirst({
    select: { slug: true },
    where: { complainantId: actorBig, slug: input.slug },
  });

  if (complaint !== null) {
    return { kind: "concern", slug: complaint.slug };
  }

  return null;
};

const readConcernDetailImpl = async (
  db: Database,
  input: { actorId: string; slug: string }
): Promise<ConcernDetail | null> => {
  const actorBig = toBigIntId(input.actorId);

  if (actorBig === null) {
    return null;
  }

  const complaint = await db.companyComplaint.findFirst({
    select: {
      company: { select: { registeredName: true } },
      createdAt: true,
      details: true,
      id: true,
      placement: { select: { positionTitle: true } },
      resolutionReason: true,
      resolvedAt: true,
      slug: true,
      status: true,
      subject: true,
    },
    where: { complainantId: actorBig, slug: input.slug },
  });

  if (complaint === null) {
    return null;
  }

  const [thread, urgentContacts] = await Promise.all([
    findThreadLink(db, {
      actorId: actorBig,
      subjectId: complaint.id,
      subjectType: "company_complaint",
    }),
    readUrgentContacts(db),
  ]);

  const statusGroup = requestStatusGroupOf("concern", complaint.status);

  return {
    companyName: complaint.company.registeredName,
    createdAt: iso(complaint.createdAt),
    details: complaint.details,
    kind: "concern",
    office: "Company Manager",
    placementTitle: complaint.placement?.positionTitle ?? null,
    resolutionReason: complaint.resolutionReason,
    resolvedAt: isoOrNull(complaint.resolvedAt),
    slug: complaint.slug,
    status: complaint.status,
    statusGroup,
    statusLabel: requestStatusLabelOf("concern", complaint.status),
    subject: complaint.subject,
    thread,
    urgentContacts,
  };
};

const readCorrectionPrefillImpl = async (
  db: Database,
  actorId: string
): Promise<CorrectionPrefill | null> => {
  const actorBig = toBigIntId(actorId);

  if (actorBig === null) {
    return null;
  }

  const user = await db.user.findFirst({
    select: {
      birthday: true,
      email: true,
      extensionName: true,
      gender: true,
      givenName: true,
      middleName: true,
      studentProfile: { select: { studentId: true } },
      surname: true,
    },
    where: { archivedAt: null, id: actorBig, role: "student" },
  });

  return user === null ? null : prefillOfUser(user);
};

const readNewRequestOptionsImpl = async (
  db: Database,
  actorId: string
): Promise<NewRequestOptions> => {
  const actorBig = toBigIntId(actorId);

  if (actorBig === null) {
    return {
      concernBlockedReason:
        "A concern can be submitted when you have a placement company on record. Contact the OJT office.",
      concernCompanies: [],
      correction: null,
      placement: null,
      urgentContacts: [],
    };
  }

  const [placementRow, user, companyRows, urgentContacts] = await Promise.all([
    db.placement.findFirst({
      orderBy: { confirmedAt: "desc" },
      select: {
        adviser: { select: { name: true } },
        company: { select: { registeredName: true } },
        officialStartDate: true,
        positionTitle: true,
        requiredHoursSnapshot: true,
        status: true,
        timeRecords: {
          select: { renderedMinutes: true },
          where: { status: "approved" },
        },
      },
      where: {
        status: { in: [...ongoingPlacementStatuses] },
        studentId: actorBig,
      },
    }),
    db.user.findFirst({
      select: {
        birthday: true,
        email: true,
        extensionName: true,
        gender: true,
        givenName: true,
        middleName: true,
        studentProfile: { select: { studentId: true } },
        surname: true,
      },
      where: { archivedAt: null, id: actorBig, role: "student" },
    }),
    db.placement.findMany({
      orderBy: { confirmedAt: "desc" },
      select: {
        company: { select: { id: true, registeredName: true } },
      },
      where: { studentId: actorBig },
    }),
    readUrgentContacts(db),
  ]);

  const placement: PlacementRequestContext | null =
    placementRow === null
      ? null
      : {
          adviserName: placementRow.adviser?.name ?? null,
          approvedMinutes: placementRow.timeRecords.reduce(
            (total, record) => total + (record.renderedMinutes ?? 0),
            0
          ),
          companyName: placementRow.company.registeredName,
          eligibleTypes: placementEligibleTypesForStatus(placementRow.status),
          note: placementEligibilityNoteForStatus(placementRow.status),
          officialStartDate: dateOnlyOrNull(placementRow.officialStartDate),
          positionTitle: placementRow.positionTitle,
          requiredMinutes: placementRow.requiredHoursSnapshot * 60,
          status: placementRow.status,
        };

  const companies: RequestCompanyOption[] = [];
  const seenCompanies = new Set<string>();

  for (const row of companyRows) {
    const id = String(row.company.id);

    if (seenCompanies.has(id)) {
      continue;
    }

    seenCompanies.add(id);
    companies.push({ id, name: row.company.registeredName });
  }

  return {
    concernBlockedReason:
      companies.length === 0
        ? "A concern can be submitted when you have a placement company on record. Contact the OJT office."
        : null,
    concernCompanies: companies,
    correction: user === null ? null : prefillOfUser(user),
    placement,
    urgentContacts,
  };
};

const readPlacementContextImpl = async (
  db: Database,
  actorId: string
): Promise<PlacementContextRecord | null> => {
  const actorBig = toBigIntId(actorId);

  if (actorBig === null) {
    return null;
  }

  const placement = await db.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: { id: true, status: true },
    where: {
      status: { in: [...ongoingPlacementStatuses] },
      studentId: actorBig,
    },
  });

  return placement === null
    ? null
    : { placementId: String(placement.id), status: placement.status };
};

const createPlacementRequestImpl = async (
  db: Database,
  input: CreatePlacementRequestInput
): Promise<CreatePlacementRequestResult> =>
  await db.$transaction(async (tx) => {
    const actorBig = requireBigInt(
      input.actorId,
      "The student record is missing."
    );

    const placementBig = requireBigInt(
      input.placementId,
      "The placement record is missing."
    );

    const placement = await tx.placement.findFirst({
      select: {
        adviser: {
          select: { archivedAt: true, id: true, name: true, role: true },
        },
        company: { select: { registeredName: true } },
        id: true,
        officialCompletionDate: true,
        officialStartDate: true,
        positionTitle: true,
        schedule: true,
        status: true,
      },
      where: { id: placementBig, studentId: actorBig },
    });

    if (placement === null) {
      throw failWith(
        appConflictError("Your placement is not available for this request.")
      );
    }

    const eligible = placementEligibleTypesForStatus(placement.status);

    if (!eligible.some((candidate) => candidate === input.draft.requestType)) {
      throw failWith(
        appConflictError(
          "That request type is not available for your placement now."
        )
      );
    }

    const pendingForPlacement = await tx.placementChangeRequest.findMany({
      select: { reason: true, requestType: true },
      where: {
        placementId: placement.id,
        status: { in: ["pending", "under_review"] },
      },
    });

    if (
      pendingForPlacement.some(
        (existing) =>
          existing.requestType === input.draft.requestType &&
          existing.reason.trim() === input.draft.reason
      )
    ) {
      throw failWith(
        appConflictError(
          "You already have a pending request of this type with the same explanation."
        )
      );
    }

    const previousValues: Record<string, string> = {
      companyName: placement.company.registeredName,
      positionTitle: placement.positionTitle,
      status: placement.status,
    };

    if (placement.schedule !== null && placement.schedule.trim().length > 0) {
      previousValues["schedule"] = placement.schedule;
    }

    const startDate = dateOnlyOrNull(placement.officialStartDate);

    if (startDate !== null) {
      previousValues["officialStartDate"] = startDate;
    }

    const completionDate = dateOnlyOrNull(placement.officialCompletionDate);

    if (completionDate !== null) {
      previousValues["officialCompletionDate"] = completionDate;
    }

    const proposedChanges: Record<string, string> = {
      category: input.draft.category,
    };

    if (input.draft.effectiveDate !== null) {
      proposedChanges["effectiveDate"] = input.draft.effectiveDate;
    }

    if (input.draft.replacementReadiness !== null) {
      proposedChanges["replacementReadiness"] =
        input.draft.replacementReadiness;
    }

    const request = await tx.placementChangeRequest.create({
      data: {
        placementId: placement.id,
        previousValues,
        proposedChanges,
        reason: input.draft.reason,
        requestType: input.draft.requestType,
        requestedById: actorBig,
        slug: `placement-request-${randomUUID()}`,
        status: "pending",
      },
      select: { id: true, slug: true },
    });

    await appendAuditRow(tx, {
      action: "placement_request.create",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { requestType: input.draft.requestType },
      outcome: "done",
      targetId: request.slug,
      targetType: "placement_change_request",
    });

    const {adviser} = placement;

    if (adviser !== null && adviser.archivedAt === null) {
      await createThreadForSubject(tx, {
        actorId: actorBig,
        actorRole: input.actorRole,
        audienceId: adviser.id,
        audienceRole: adviser.role,
        now: input.now,
        subjectId: request.id,
        subjectSlug: request.slug,
        subjectType: "placement_request",
        title: `${placementChangeTypeLabelOf(input.draft.requestType)} request`,
      });
    }

    return {
      adviserName: adviser?.name ?? null,
      companyName: placement.company.registeredName,
      slug: request.slug,
      typeLabel: placementChangeTypeLabelOf(input.draft.requestType),
    };
  });

const createAccountCorrectionImpl = async (
  db: Database,
  input: CreateAccountCorrectionInput
): Promise<CreateAccountCorrectionResult> =>
  await db.$transaction(async (tx) => {
    const actorBig = requireBigInt(
      input.actorId,
      "The student record is missing."
    );

    const user = await tx.user.findFirst({
      select: { id: true, studentProfile: { select: { id: true } } },
      where: { archivedAt: null, id: actorBig, role: "student" },
    });

    if (user === null || user.studentProfile === null) {
      throw failWith(appNotFoundError("Student record not found."));
    }

    const request = await tx.accountCorrectionRequest.create({
      data: {
        previousValues: input.previousValues,
        proposedChanges: input.proposedChanges,
        reason: input.reason,
        recordVersion: 1,
        requesterId: actorBig,
        slug: `account-correction-${randomUUID()}`,
        status: "pending",
        targetUserId: actorBig,
      },
      select: { id: true, slug: true },
    });

    await appendAuditRow(tx, {
      action: "account_correction_request.create",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { fields: Object.keys(input.proposedChanges) },
      outcome: "done",
      targetId: request.slug,
      targetType: "account_correction_request",
    });

    const admin = await tx.user.findFirst({
      orderBy: { id: "asc" },
      select: { id: true, role: true },
      where: { archivedAt: null, role: "admin", status: "active" },
    });

    if (admin !== null) {
      await createThreadForSubject(tx, {
        actorId: actorBig,
        actorRole: input.actorRole,
        audienceId: admin.id,
        audienceRole: admin.role,
        now: input.now,
        subjectId: request.id,
        subjectSlug: request.slug,
        subjectType: "account_correction",
        title: "Account correction",
      });
    }

    return { slug: request.slug };
  });

const createConcernImpl = async (
  db: Database,
  input: CreateConcernInput
): Promise<CreateConcernResult> =>
  await db.$transaction(async (tx) => {
    const actorBig = requireBigInt(
      input.actorId,
      "The student record is missing."
    );

    const companyBig = requireBigInt(
      input.companyId,
      "Choose a company from your placement records."
    );

    const placement = await tx.placement.findFirst({
      orderBy: { confirmedAt: "desc" },
      select: { id: true },
      where: { companyId: companyBig, studentId: actorBig },
    });

    if (placement === null) {
      throw failWith(
        appValidationError("Choose a company from your placement records.")
      );
    }

    const complaint = await tx.companyComplaint.create({
      data: {
        companyId: companyBig,
        complainantId: actorBig,
        details: input.details,
        placementId: placement.id,
        slug: `concern-${randomUUID()}`,
        status: "submitted",
        subject: input.subject,
      },
      select: {
        company: { select: { registeredName: true } },
        slug: true,
        subject: true,
      },
    });

    await appendAuditRow(tx, {
      action: "company_complaint.create",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { companyId: input.companyId },
      outcome: "done",
      targetId: complaint.slug,
      targetType: "company_complaint",
    });

    return {
      companyName: complaint.company.registeredName,
      slug: complaint.slug,
      subject: complaint.subject,
    };
  });

const withdrawRequestImpl = async (
  db: Database,
  input: { actorId: string; actorRole: string; slug: string }
): Promise<WithdrawRepositoryResult> => {
  const actorBig = toBigIntId(input.actorId);

  if (actorBig === null) {
    return { kind: "not_found" };
  }

  const placementRequest = await db.placementChangeRequest.findFirst({
    select: {
      id: true,
      placement: { select: { company: { select: { registeredName: true } } } },
      requestType: true,
      slug: true,
      status: true,
    },
    where: { placement: { studentId: actorBig }, slug: input.slug },
  });

  if (placementRequest !== null) {
    if (!canWithdrawRequest("placement_change", placementRequest.status)) {
      return {
        kind: "not_withdrawable",
        requestKind: "placement_change",
        status: placementRequest.status,
      };
    }

    const outcome = await db.$transaction(
      async (tx): Promise<WithdrawRepositoryResult> => {
        const updated = await tx.placementChangeRequest.updateMany({
          data: { status: "cancelled" },
          where: {
            id: placementRequest.id,
            status: { in: ["pending", "under_review"] },
          },
        });

        if (updated.count === 0) {
          return {
            kind: "not_withdrawable",
            requestKind: "placement_change",
            status: placementRequest.status,
          };
        }

        await appendAuditRow(tx, {
          action: "placement_request.withdraw",
          actorId: input.actorId,
          actorRole: input.actorRole,
          outcome: "done",
          targetId: placementRequest.slug,
          targetType: "placement_change_request",
        });

        return {
          kind: "withdrawn",
          requestKind: "placement_change",
          slug: placementRequest.slug,
          subjectLabel: `${placementChangeTypeLabelOf(placementRequest.requestType).toLowerCase()} request for ${placementRequest.placement.company.registeredName}`,
        };
      }
    );

    return outcome;
  }

  const correction = await db.accountCorrectionRequest.findFirst({
    select: { id: true, slug: true, status: true },
    where: {
      OR: [{ requesterId: actorBig }, { targetUserId: actorBig }],
      slug: input.slug,
    },
  });

  if (correction !== null) {
    if (!canWithdrawRequest("account_correction", correction.status)) {
      return {
        kind: "not_withdrawable",
        requestKind: "account_correction",
        status: correction.status,
      };
    }

    const outcome = await db.$transaction(
      async (tx): Promise<WithdrawRepositoryResult> => {
        const updated = await tx.accountCorrectionRequest.updateMany({
          data: { status: "cancelled" },
          where: {
            id: correction.id,
            status: { in: ["pending", "under_review"] },
          },
        });

        if (updated.count === 0) {
          return {
            kind: "not_withdrawable",
            requestKind: "account_correction",
            status: correction.status,
          };
        }

        await appendAuditRow(tx, {
          action: "account_correction_request.withdraw",
          actorId: input.actorId,
          actorRole: input.actorRole,
          outcome: "done",
          targetId: correction.slug,
          targetType: "account_correction_request",
        });

        return {
          kind: "withdrawn",
          requestKind: "account_correction",
          slug: correction.slug,
          subjectLabel: "account correction request",
        };
      }
    );

    return outcome;
  }

  const privacy = await db.privacyRequest.findFirst({
    select: { status: true },
    where: { requesterId: actorBig, slug: input.slug },
  });

  if (privacy !== null) {
    return {
      kind: "not_withdrawable",
      requestKind: "privacy",
      status: privacy.status,
    };
  }

  const complaint = await db.companyComplaint.findFirst({
    select: { status: true },
    where: { complainantId: actorBig, slug: input.slug },
  });

  if (complaint !== null) {
    return {
      kind: "not_withdrawable",
      requestKind: "concern",
      status: complaint.status,
    };
  }

  return { kind: "not_found" };
};

export const createPrismaRequestsRepository = (
  db: Database
): RequestsRepositoryContract => ({
  createAccountCorrection: (input) =>
    Effect.tryPromise({
      catch: (cause) =>
        asAppError(cause, "Could not submit the correction request."),
      try: async () => await createAccountCorrectionImpl(db, input),
    }),
  createConcern: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not submit the concern."),
      try: async () => await createConcernImpl(db, input),
    }),
  createPlacementRequest: (input) =>
    Effect.tryPromise({
      catch: (cause) =>
        asAppError(cause, "Could not submit the placement request."),
      try: async () => await createPlacementRequestImpl(db, input),
    }),
  listOwnRequests: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read your requests."),
      try: async () => await listOwnRequestRows(db, input.actorId),
    }),
  readConcernDetail: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the concern."),
      try: async () => await readConcernDetailImpl(db, input),
    }),
  readCorrectionPrefill: (input) =>
    Effect.tryPromise({
      catch: (cause) =>
        asAppError(cause, "Could not read your account record."),
      try: async () => await readCorrectionPrefillImpl(db, input.actorId),
    }),
  readDetail: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the request."),
      try: async () => await readDetailImpl(db, input),
    }),
  readNewRequestOptions: (input) =>
    Effect.tryPromise({
      catch: (cause) =>
        asAppError(cause, "Could not load the request options."),
      try: async () => await readNewRequestOptionsImpl(db, input.actorId),
    }),
  readPlacementContext: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read your placement."),
      try: async () => await readPlacementContextImpl(db, input.actorId),
    }),
  withdrawRequest: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not withdraw the request."),
      try: async () => await withdrawRequestImpl(db, input),
    }),
});
