import { randomUUID } from "node:crypto";

import type { Prisma, ThreadSubjectType } from "@catalyst-v2/db/generated";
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
import {
  isRequestError,
  requestConflictError,
  requestDatabaseError,
  requestNotFoundError,
  requestValidationError,
} from "@core/modules/requests/application/request-errors";
import type {
  RequestDatabaseReason,
  RequestValidationReason,
} from "@core/modules/requests/application/request-errors";
import {
  canWithdrawRequest,
  concernContactsFromSetting,
  correctionChangesOf,
  isPlacementChangeType,
  placementChangeTypeLabelOf,
  placementEligibleTypesForStatus,
  placementEligibilityNoteForStatus,
  placementPreviousSnapshotOf,
  placementProposedChangesOf,
  previewText,
  privacyRequestTypeLabelOf,
  requestStatusGroupOf,
  requestStatusLabelOf,
  stringRecordOf,
} from "@core/modules/requests/domain/requests";
import type {
  AccountCorrectionDetail,
  ConcernDetail,
  ConcernUrgentContact,
  CorrectionPrefill,
  NewRequestOptions,
  PlacementRequestContext,
  PlacementRequestDetail,
  RequestCompanyOption,
  RequestDetailResolution,
  RequestListRow,
  RequestThreadLink,
} from "@core/modules/requests/domain/requests";
import { toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Schema } from "effect";

import {
  adminUserRowSchema,
  companyOptionRowSchema,
  complaintCreatedRowSchema,
  complaintDetailRowSchema,
  complaintListRowSchema,
  correctionDetailRowSchema,
  correctionListRowSchema,
  idRowSchema,
  idSlugRowSchema,
  pendingPlacementRequestRowSchema,
  placementContextRowSchema,
  placementForRequestRowSchema,
  placementListRowSchema,
  placementRequestContextRowSchema,
  placementRequestDetailRowSchema,
  prefillUserRowSchema,
  privacyListRowSchema,
  settingValueRowSchema,
  slugRowSchema,
  studentUserRowSchema,
  threadLinkRowSchema,
  threadRowSchema,
  withdrawComplaintRowSchema,
  withdrawCorrectionRowSchema,
  withdrawPlacementRowSchema,
  withdrawPrivacyRowSchema,
} from "./requests-row-schemas";

type TransactionClient = DatabaseClient;

type ThreadClient = Pick<DatabaseClient, "communicationThread">;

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

const asRequestError = (cause: unknown, reason: RequestDatabaseReason) =>
  isRequestError(cause) ? cause : requestDatabaseError(reason, cause);

const requireBigInt = (value: string, reason: RequestValidationReason) => {
  const parsed = toBigIntId(value);

  if (parsed === null) {
    throw requestValidationError(reason);
  }

  return parsed;
};

const iso = (value: Date) => value.toISOString();

const storedJsonOf = (value: Prisma.JsonValue) =>
  Schema.is(Schema.Json)(value) ? value : undefined;

const isoOrNull = (value: Date | null) =>
  value === null ? null : value.toISOString();

const dateOnlyOrNull = (value: Date | null) =>
  value === null ? null : value.toISOString().slice(0, 10);

const staffParticipantRole = (role: string) => {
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
) => {
  const thread = await client.communicationThread.findFirst({
    orderBy: { createdAt: "asc" },
    select: { slug: true, status: true },
    where: {
      subjectId: input.subjectId,
      subjectType: input.subjectType,
      threadParticipants: { some: { userId: input.actorId } },
    },
  });

  if (thread === null) {
    return null;
  }

  const decoded = decodeRow(threadLinkRowSchema, thread);

  return { slug: decoded.slug, status: decoded.status };
};

const threadLinksFor = async (
  db: DatabaseClient,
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

  for (const threadInput of threads) {
    const thread = decodeRow(threadRowSchema, threadInput);
    const key = `${thread.subjectType}:${String(thread.subjectId)}`;

    if (!links.has(key)) {
      links.set(key, { slug: thread.slug, status: thread.status });
    }
  }

  return links;
};

const createThreadForSubject = async (
  db: TransactionClient,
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
  const thread = await db.communicationThread.create({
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

  const decodedThread = decodeRow(slugRowSchema, thread);

  await appendAuditRow(db, {
    action: "inbox.thread.start",
    actorId: String(input.actorId),
    actorRole: input.actorRole,
    metadata: {
      subjectSlug: input.subjectSlug,
      subjectType: input.subjectType,
    },
    outcome: "done",
    targetId: decodedThread.slug,
    targetType: "communication_thread",
  });

  return decodedThread.slug;
};

const officeForAdviser = (adviserName: string | null) => {
  const name = adviserName?.trim() ?? "";

  return name.length > 0 ? `Adviser · ${name}` : "OJT office";
};

const prefillOfUser = (userInput: {
  birthday: Date | null;
  email: string;
  extensionName: string | null;
  gender: string | null;
  givenName: string;
  middleName: string | null;
  studentProfile: { studentId: string } | null;
  surname: string;
}) => {
  const user = decodeRow(prefillUserRowSchema, userInput);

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
  } satisfies CorrectionPrefill;
};

const readUrgentContacts = async (db: DatabaseClient) => {
  const settings = await db.systemSetting.findMany({
    select: { settingValue: true },
    where: { settingKey: { in: urgentContactKeys } },
  });

  const contacts: ConcernUrgentContact[] = [];
  const seen = new Set<string>();

  for (const settingInput of settings) {
    const setting = decodeRow(settingValueRowSchema, settingInput);

    for (const contact of concernContactsFromSetting(
      storedJsonOf(setting.settingValue)
    )) {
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

const listOwnRequestRows = async (db: DatabaseClient, actorId: string) => {
  const actorBig = toBigIntId(actorId);

  if (actorBig === null) {
    return [];
  }

  const [
    placementRowInputs,
    correctionRowInputs,
    privacyRowInputs,
    complaintRowInputs,
  ] = await Promise.all([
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

  const placementRows = placementRowInputs.map((row) =>
    decodeRow(placementListRowSchema, row)
  );

  const correctionRows = correctionRowInputs.map((row) =>
    decodeRow(correctionListRowSchema, row)
  );

  const privacyRows = privacyRowInputs.map((row) =>
    decodeRow(privacyListRowSchema, row)
  );

  const complaintRows = complaintRowInputs.map((row) =>
    decodeRow(complaintListRowSchema, row)
  );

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
    const previous = stringRecordOf(storedJsonOf(row.previousValues));
    const proposed = stringRecordOf(storedJsonOf(row.proposedChanges)) ?? {};
    const changes = correctionChangesOf(previous, proposed);
    const labels = changes.map((change) => change.label);
    const [first] = changes;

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
  db: DatabaseClient,
  input: { actorId: string; slug: string }
) => {
  const actorBig = toBigIntId(input.actorId);

  if (actorBig === null) {
    return null;
  }

  const placementRequestRow = await db.placementChangeRequest.findFirst({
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

  const placementRequest =
    placementRequestRow === null
      ? null
      : decodeRow(placementRequestDetailRowSchema, placementRequestRow);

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
      previous: placementPreviousSnapshotOf(
        storedJsonOf(placementRequest.previousValues)
      ),
      proposed: placementProposedChangesOf(
        storedJsonOf(placementRequest.proposedChanges)
      ),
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

    return { kind: "detail", value: detail } satisfies RequestDetailResolution;
  }

  const correctionRow = await db.accountCorrectionRequest.findFirst({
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

  const correction =
    correctionRow === null
      ? null
      : decodeRow(correctionDetailRowSchema, correctionRow);

  if (correction !== null) {
    const statusGroup = requestStatusGroupOf(
      "account_correction",
      correction.status
    );

    const previous = stringRecordOf(storedJsonOf(correction.previousValues));

    const proposed =
      stringRecordOf(storedJsonOf(correction.proposedChanges)) ?? {};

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

    return { kind: "detail", value: detail } satisfies RequestDetailResolution;
  }

  const privacy = await db.privacyRequest.findFirst({
    select: { slug: true },
    where: { requesterId: actorBig, slug: input.slug },
  });

  if (privacy !== null) {
    return {
      kind: "privacy",
      slug: decodeRow(slugRowSchema, privacy).slug,
    } satisfies RequestDetailResolution;
  }

  const complaint = await db.companyComplaint.findFirst({
    select: { slug: true },
    where: { complainantId: actorBig, slug: input.slug },
  });

  if (complaint !== null) {
    return {
      kind: "concern",
      slug: decodeRow(slugRowSchema, complaint).slug,
    } satisfies RequestDetailResolution;
  }

  return null;
};

const readConcernDetailImpl = async (
  db: DatabaseClient,
  input: { actorId: string; slug: string }
) => {
  const actorBig = toBigIntId(input.actorId);

  if (actorBig === null) {
    return null;
  }

  const complaintRow = await db.companyComplaint.findFirst({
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

  if (complaintRow === null) {
    return null;
  }

  const complaint = decodeRow(complaintDetailRowSchema, complaintRow);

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
  } satisfies ConcernDetail;
};

const readCorrectionPrefillImpl = async (
  db: DatabaseClient,
  actorId: string
) => {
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
  db: DatabaseClient,
  actorId: string
) => {
  const actorBig = toBigIntId(actorId);

  if (actorBig === null) {
    return {
      concernBlockedReason:
        "A concern can be submitted when you have a placement company on record. Contact the OJT office.",
      concernCompanies: [],
      correction: null,
      placement: null,
      urgentContacts: [],
    } satisfies NewRequestOptions;
  }

  const [placementRowInput, user, companyRowInputs, urgentContacts] =
    await Promise.all([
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

  const placementRow =
    placementRowInput === null
      ? null
      : decodeRow(placementRequestContextRowSchema, placementRowInput);

  const companyRows = companyRowInputs.map((row) =>
    decodeRow(companyOptionRowSchema, row)
  );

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
  } satisfies NewRequestOptions;
};

const readPlacementContextImpl = async (
  db: DatabaseClient,
  actorId: string
) => {
  const actorBig = toBigIntId(actorId);

  if (actorBig === null) {
    return null;
  }

  const placementRow = await db.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: { id: true, status: true },
    where: {
      status: { in: [...ongoingPlacementStatuses] },
      studentId: actorBig,
    },
  });

  if (placementRow === null) {
    return null;
  }

  const placement = decodeRow(placementContextRowSchema, placementRow);

  return {
    placementId: String(placement.id),
    status: placement.status,
  } satisfies PlacementContextRecord;
};

const assertPlacementRequestEligible = (
  status: string,
  requestType: string
) => {
  if (
    !placementEligibleTypesForStatus(status).some(
      (candidate) => candidate === requestType
    )
  ) {
    throw requestConflictError(
      "that_request_type_is_not_available_for_your_placement_now"
    );
  }
};

const assertNoPendingPlacementRequest = async (
  db: DatabaseClient,
  placementId: bigint,
  draft: { readonly reason: string; readonly requestType: string }
) => {
  const pendingForPlacementRows = await db.placementChangeRequest.findMany({
    select: { reason: true, requestType: true },
    where: {
      placementId,
      status: { in: ["pending", "under_review"] },
    },
  });

  const pendingForPlacement = pendingForPlacementRows.map((row) =>
    decodeRow(pendingPlacementRequestRowSchema, row)
  );

  if (
    pendingForPlacement.some(
      (existing) =>
        existing.requestType === draft.requestType &&
        existing.reason.trim() === draft.reason
    )
  ) {
    throw requestConflictError(
      "you_already_have_a_pending_request_of_this_type_with_the_same_explanation"
    );
  }
};

const previousPlacementValuesOf = (placement: {
  readonly company: { readonly registeredName: string };
  readonly officialCompletionDate: Date | null;
  readonly officialStartDate: Date | null;
  readonly positionTitle: string;
  readonly schedule: string | null;
  readonly status: string;
}) => {
  const entries: [string, string][] = [
    ["companyName", placement.company.registeredName],
    ["positionTitle", placement.positionTitle],
    ["status", placement.status],
  ];

  if (placement.schedule !== null && placement.schedule.trim().length > 0) {
    entries.push(["schedule", placement.schedule]);
  }

  const startDate = dateOnlyOrNull(placement.officialStartDate);

  if (startDate !== null) {
    entries.push(["officialStartDate", startDate]);
  }

  const completionDate = dateOnlyOrNull(placement.officialCompletionDate);

  if (completionDate !== null) {
    entries.push(["officialCompletionDate", completionDate]);
  }

  return Object.fromEntries(entries);
};

const proposedPlacementChangesOf = (draft: {
  readonly category: string;
  readonly effectiveDate: string | null;
  readonly replacementReadiness: string | null;
}) => {
  const entries: [string, string][] = [["category", draft.category]];

  if (draft.effectiveDate !== null) {
    entries.push(["effectiveDate", draft.effectiveDate]);
  }

  if (draft.replacementReadiness !== null) {
    entries.push(["replacementReadiness", draft.replacementReadiness]);
  }

  return Object.fromEntries(entries);
};

const createPlacementRequestImpl = async (
  db: DatabaseClient,
  input: CreatePlacementRequestInput
) =>
  await (async () => {
    const actorBig = requireBigInt(
      input.actorId,
      "the_student_record_is_missing"
    );

    const placementBig = requireBigInt(
      input.placementId,
      "the_placement_record_is_missing"
    );

    const placementRow = await db.placement.findFirst({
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

    if (placementRow === null) {
      throw requestConflictError(
        "your_placement_is_not_available_for_this_request"
      );
    }

    const placement = decodeRow(placementForRequestRowSchema, placementRow);

    assertPlacementRequestEligible(placement.status, input.draft.requestType);
    await assertNoPendingPlacementRequest(db, placement.id, input.draft);

    const previousValues = previousPlacementValuesOf(placement);
    const proposedChanges = proposedPlacementChangesOf(input.draft);

    const request = decodeRow(
      idSlugRowSchema,
      await db.placementChangeRequest.create({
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
      })
    );

    await appendAuditRow(db, {
      action: "placement_request.create",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { requestType: input.draft.requestType },
      outcome: "done",
      targetId: request.slug,
      targetType: "placement_change_request",
    });

    const { adviser } = placement;

    if (adviser !== null && adviser.archivedAt === null) {
      await createThreadForSubject(db, {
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
    } satisfies CreatePlacementRequestResult;
  })();

const createAccountCorrectionImpl = async (
  db: DatabaseClient,
  input: CreateAccountCorrectionInput
) =>
  await (async () => {
    const actorBig = requireBigInt(
      input.actorId,
      "the_student_record_is_missing"
    );

    const user = await db.user.findFirst({
      select: { id: true, studentProfile: { select: { id: true } } },
      where: { archivedAt: null, id: actorBig, role: "student" },
    });

    if (user === null) {
      throw requestNotFoundError("student_record_not_found");
    }

    const decodedUser = decodeRow(studentUserRowSchema, user);

    if (decodedUser.studentProfile === null) {
      throw requestNotFoundError("student_record_not_found");
    }

    const request = decodeRow(
      idSlugRowSchema,
      await db.accountCorrectionRequest.create({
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
      })
    );

    await appendAuditRow(db, {
      action: "account_correction_request.create",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { fields: Object.keys(input.proposedChanges) },
      outcome: "done",
      targetId: request.slug,
      targetType: "account_correction_request",
    });

    const admin = await db.user.findFirst({
      orderBy: { id: "asc" },
      select: { id: true, role: true },
      where: { archivedAt: null, role: "admin", status: "active" },
    });

    if (admin !== null) {
      const decodedAdmin = decodeRow(adminUserRowSchema, admin);

      await createThreadForSubject(db, {
        actorId: actorBig,
        actorRole: input.actorRole,
        audienceId: decodedAdmin.id,
        audienceRole: decodedAdmin.role,
        now: input.now,
        subjectId: request.id,
        subjectSlug: request.slug,
        subjectType: "account_correction",
        title: "Account correction",
      });
    }

    return { slug: request.slug } satisfies CreateAccountCorrectionResult;
  })();

const createConcernImpl = async (
  db: DatabaseClient,
  input: CreateConcernInput
) =>
  await (async () => {
    const actorBig = requireBigInt(
      input.actorId,
      "the_student_record_is_missing"
    );

    const companyBig = requireBigInt(
      input.companyId,
      "choose_a_company_from_your_placement_records"
    );

    const placementRow = await db.placement.findFirst({
      orderBy: { confirmedAt: "desc" },
      select: { id: true },
      where: { companyId: companyBig, studentId: actorBig },
    });

    if (placementRow === null) {
      throw requestValidationError(
        "choose_a_company_from_your_placement_records"
      );
    }

    const placement = decodeRow(idRowSchema, placementRow);

    const complaintRow = await db.companyComplaint.create({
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

    const complaint = decodeRow(complaintCreatedRowSchema, complaintRow);

    await appendAuditRow(db, {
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
    } satisfies CreateConcernResult;
  })();

const withdrawRequestImpl = async (
  db: DatabaseClient,
  input: { actorId: string; actorRole: string; slug: string }
) => {
  const actorBig = toBigIntId(input.actorId);

  if (actorBig === null) {
    return { kind: "not_found" } satisfies WithdrawRepositoryResult;
  }

  const placementRequestRow = await db.placementChangeRequest.findFirst({
    select: {
      id: true,
      placement: { select: { company: { select: { registeredName: true } } } },
      requestType: true,
      slug: true,
      status: true,
    },
    where: { placement: { studentId: actorBig }, slug: input.slug },
  });

  const placementRequest =
    placementRequestRow === null
      ? null
      : decodeRow(withdrawPlacementRowSchema, placementRequestRow);

  if (placementRequest !== null) {
    if (!canWithdrawRequest("placement_change", placementRequest.status)) {
      return {
        kind: "not_withdrawable",
        requestKind: "placement_change",
        status: placementRequest.status,
      } satisfies WithdrawRepositoryResult;
    }

    const outcome = await (async () => {
      const updated = await db.placementChangeRequest.updateMany({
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
        } satisfies WithdrawRepositoryResult;
      }

      await appendAuditRow(db, {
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
      } satisfies WithdrawRepositoryResult;
    })();

    return outcome satisfies WithdrawRepositoryResult;
  }

  const correctionRow = await db.accountCorrectionRequest.findFirst({
    select: { id: true, slug: true, status: true },
    where: {
      OR: [{ requesterId: actorBig }, { targetUserId: actorBig }],
      slug: input.slug,
    },
  });

  const correction =
    correctionRow === null
      ? null
      : decodeRow(withdrawCorrectionRowSchema, correctionRow);

  if (correction !== null) {
    if (!canWithdrawRequest("account_correction", correction.status)) {
      return {
        kind: "not_withdrawable",
        requestKind: "account_correction",
        status: correction.status,
      } satisfies WithdrawRepositoryResult;
    }

    const outcome = await (async () => {
      const updated = await db.accountCorrectionRequest.updateMany({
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
        } satisfies WithdrawRepositoryResult;
      }

      await appendAuditRow(db, {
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
      } satisfies WithdrawRepositoryResult;
    })();

    return outcome satisfies WithdrawRepositoryResult;
  }

  const privacy = await db.privacyRequest.findFirst({
    select: { status: true },
    where: { requesterId: actorBig, slug: input.slug },
  });

  if (privacy !== null) {
    return {
      kind: "not_withdrawable",
      requestKind: "privacy",
      status: decodeRow(withdrawPrivacyRowSchema, privacy).status,
    } satisfies WithdrawRepositoryResult;
  }

  const complaint = await db.companyComplaint.findFirst({
    select: { status: true },
    where: { complainantId: actorBig, slug: input.slug },
  });

  if (complaint !== null) {
    return {
      kind: "not_withdrawable",
      requestKind: "concern",
      status: decodeRow(withdrawComplaintRowSchema, complaint).status,
    } satisfies WithdrawRepositoryResult;
  }

  return { kind: "not_found" } satisfies WithdrawRepositoryResult;
};

const createRequestsRepositoryFor = (db: DatabaseClient) =>
  ({
    createAccountCorrection: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asRequestError(cause, "could_not_submit_the_correction_request"),
        try: async () => await createAccountCorrectionImpl(db, input),
      }),
    createConcern: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequestError(cause, "could_not_submit_the_concern"),
        try: async () => await createConcernImpl(db, input),
      }),
    createPlacementRequest: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asRequestError(cause, "could_not_submit_the_placement_request"),
        try: async () => await createPlacementRequestImpl(db, input),
      }),
    listOwnRequests: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequestError(cause, "could_not_read_your_requests"),
        try: async () => await listOwnRequestRows(db, input.actorId),
      }),
    readConcernDetail: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequestError(cause, "could_not_read_the_concern"),
        try: async () => await readConcernDetailImpl(db, input),
      }),
    readCorrectionPrefill: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asRequestError(cause, "could_not_read_your_account_record"),
        try: async () => await readCorrectionPrefillImpl(db, input.actorId),
      }),
    readDetail: (input) =>
      Effect.tryPromise({
        catch: (cause) => asRequestError(cause, "could_not_read_the_request"),
        try: async () => await readDetailImpl(db, input),
      }),
    readNewRequestOptions: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asRequestError(cause, "could_not_load_the_request_options"),
        try: async () => await readNewRequestOptionsImpl(db, input.actorId),
      }),
    readPlacementContext: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asRequestError(cause, "could_not_read_your_placement"),
        try: async () => await readPlacementContextImpl(db, input.actorId),
      }),
    withdrawRequest: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asRequestError(cause, "could_not_withdraw_the_request"),
        try: async () => await withdrawRequestImpl(db, input),
      }),
  }) satisfies RequestsRepositoryContract;

const runOnRepository = <A, E>(
  use: (repository: RequestsRepositoryContract) => Effect.Effect<A, E>
) => withActiveDatabase((db) => use(createRequestsRepositoryFor(db)));

export const createPrismaRequestsRepository = () => {
  const repository: RequestsRepositoryContract = {
    createAccountCorrection: (input) =>
      runOnRepository((repo) => repo.createAccountCorrection(input)),
    createConcern: (input) =>
      runOnRepository((repo) => repo.createConcern(input)),
    createPlacementRequest: (input) =>
      runOnRepository((repo) => repo.createPlacementRequest(input)),
    listOwnRequests: (input) =>
      runOnRepository((repo) => repo.listOwnRequests(input)),
    readConcernDetail: (input) =>
      runOnRepository((repo) => repo.readConcernDetail(input)),
    readCorrectionPrefill: (input) =>
      runOnRepository((repo) => repo.readCorrectionPrefill(input)),
    readDetail: (input) => runOnRepository((repo) => repo.readDetail(input)),
    readNewRequestOptions: (input) =>
      runOnRepository((repo) => repo.readNewRequestOptions(input)),
    readPlacementContext: (input) =>
      runOnRepository((repo) => repo.readPlacementContext(input)),
    withdrawRequest: (input) =>
      runOnRepository((repo) => repo.withdrawRequest(input)),
  };

  return repository;
};
