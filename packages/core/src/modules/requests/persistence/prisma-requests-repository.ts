import { randomUUID } from "node:crypto";

import type {
  Prisma,
  ThreadSubjectType,
  UserRole,
} from "@catalyst-v2/db/generated";
import type { AuditInput } from "@core/modules/audit/audit.public";
import type {
  ReviewOutcome,
  ReviewCorrectionInput,
  VerifyCorrectionEmailInput,
  AuditOutcome,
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
  requestForbiddenError,
  requestNotFoundError,
  requestValidationError,
} from "@core/modules/requests/application/request-errors";
import type {
  RequestDatabaseReason,
  RequestValidationReason,
} from "@core/modules/requests/application/request-errors";
import {
  accountCorrectionRoles,
  canWithdrawRequest,
  concernContactsFromSetting,
  correctionChangesOf,
  isAccountCorrectionRole,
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
import {
  correctionEmailIdentifierFor,
  correctionEmailIdentifierPrefix,
  createCorrectionEmailVerification,
  isCorrectionEmailToken,
} from "@core/modules/students/students.public";
import { toBigIntId } from "@core/shared/keys";
import type { RowDecodeError } from "@core/shared/persistence-row";
import {
  decodeRowEffect,
  decodeRowResult,
  liftRowResult,
} from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Result, Schema } from "effect";

import {
  adminUserRowSchema,
  companyOptionRowSchema,
  complaintCreatedRowSchema,
  complaintDetailRowSchema,
  complaintListRowSchema,
  correctionActorRowSchema,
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
  threadLinkRowSchema,
  threadRowSchema,
  withdrawComplaintRowSchema,
  withdrawCorrectionRowSchema,
  withdrawPlacementRowSchema,
  withdrawPrivacyRowSchema,
} from "./requests-row-schemas";

type TransactionClient = DatabaseClient;

type ThreadClient = Pick<DatabaseClient, "communicationThread">;

const audited = <T>(value: T, auditEvents: readonly AuditInput[]) =>
  ({
    auditEvents,
    value,
  }) satisfies AuditOutcome<T>;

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

const decode = <A>(
  reason: RequestDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asRequestError(cause, reason));

const dbResultCall = <A>(
  reason: RequestDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause: unknown) => asRequestError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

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
  if (role === "student") {
    return "student";
  }

  if (role === "adviser") {
    return "adviser";
  }

  if (role === "admin") {
    return "admin";
  }

  if (role === "auditor") {
    return "auditor";
  }

  if (role === "company_representative") {
    return "company_representative";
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
    return Result.succeed(null);
  }

  const decodedResult = decodeRowResult(threadLinkRowSchema, thread);

  if (Result.isFailure(decodedResult)) {
    return Result.fail(decodedResult.failure);
  }

  const decoded = decodedResult.success;

  return Result.succeed({ slug: decoded.slug, status: decoded.status });
};

const threadLinksFor = async (
  db: DatabaseClient,
  actorId: bigint,
  keys: readonly { subjectId: bigint; subjectType: ThreadSubjectType }[]
) => {
  const links = new Map<string, RequestThreadLink>();

  if (keys.length === 0) {
    return Result.succeed(links);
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
    const threadResult = decodeRowResult(threadRowSchema, threadInput);

    if (Result.isFailure(threadResult)) {
      return Result.fail(threadResult.failure);
    }

    const thread = threadResult.success;
    const key = `${thread.subjectType}:${String(thread.subjectId)}`;

    if (!links.has(key)) {
      links.set(key, { slug: thread.slug, status: thread.status });
    }
  }

  return Result.succeed(links);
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
            participantRole: staffParticipantRole(input.actorRole),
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

  const decodedThreadResult = decodeRowResult(slugRowSchema, thread);

  if (Result.isFailure(decodedThreadResult)) {
    return Result.fail(decodedThreadResult.failure);
  }

  const decodedThread = decodedThreadResult.success;

  return Result.succeed(
    audited(decodedThread.slug, [
      {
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
      },
    ])
  );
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
  role: "admin" | "auditor" | "company_representative" | "student" | "adviser";
  staffProfile: { employeeId: string | null } | null;
  studentProfile: { studentId: string } | null;
  surname: string;
}) =>
  Result.map(decodeRowResult(prefillUserRowSchema, userInput), (user) => {
    const student = user.role === "student";

    if (student && user.studentProfile === null) {
      return null;
    }

    return {
      birthday: student ? (dateOnlyOrNull(user.birthday) ?? "") : "",
      email: user.email,
      employeeId:
        user.role === "adviser" || user.role === "auditor"
          ? (user.staffProfile?.employeeId ?? "")
          : "",
      extensionName: user.extensionName ?? "",
      gender: student ? (user.gender ?? "") : "",
      givenName: user.givenName,
      middleName: user.middleName ?? "",
      studentId: student ? (user.studentProfile?.studentId ?? "") : "",
      surname: user.surname,
    } satisfies CorrectionPrefill;
  });

const readUrgentContacts = async (db: DatabaseClient) => {
  const settings = await db.systemSetting.findMany({
    select: { settingValue: true },
    where: { settingKey: { in: urgentContactKeys } },
  });

  const contacts: ConcernUrgentContact[] = [];
  const seen = new Set<string>();

  for (const settingInput of settings) {
    const settingResult = decodeRowResult(settingValueRowSchema, settingInput);

    if (Result.isFailure(settingResult)) {
      return Result.fail(settingResult.failure);
    }

    for (const contact of concernContactsFromSetting(
      storedJsonOf(settingResult.success.settingValue)
    )) {
      const key = `${contact.label}|${contact.contact}`;

      if (seen.has(key)) {
        continue;
      }

      seen.add(key);
      contacts.push(contact);
    }
  }

  return Result.succeed(contacts.slice(0, 6));
};

const listOwnRequestRows = async (db: DatabaseClient, actorId: string) => {
  const actorBig = toBigIntId(actorId);

  if (actorBig === null) {
    return Result.succeed([]);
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

  const decodedRowsResult = Result.all({
    placementRows: Result.all(
      placementRowInputs.map((row) =>
        decodeRowResult(placementListRowSchema, row)
      )
    ),
    correctionRows: Result.all(
      correctionRowInputs.map((row) =>
        decodeRowResult(correctionListRowSchema, row)
      )
    ),
    privacyRows: Result.all(
      privacyRowInputs.map((row) => decodeRowResult(privacyListRowSchema, row))
    ),
    complaintRows: Result.all(
      complaintRowInputs.map((row) =>
        decodeRowResult(complaintListRowSchema, row)
      )
    ),
  });

  if (Result.isFailure(decodedRowsResult)) {
    return Result.fail(decodedRowsResult.failure);
  }

  const { placementRows, correctionRows, privacyRows, complaintRows } =
    decodedRowsResult.success;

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

  const threadsResult = await threadLinksFor(db, actorBig, threadKeys);

  if (Result.isFailure(threadsResult)) {
    return Result.fail(threadsResult.failure);
  }

  const threads = threadsResult.success;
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
      office: "Company Auditor",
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

  return Result.succeed(rows);
};

const placementDetailResultFor = async (
  db: DatabaseClient,
  actorBig: bigint,
  placementRequest: Schema.Schema.Type<typeof placementRequestDetailRowSchema>
) => {
  const requestType = isPlacementChangeType(placementRequest.requestType)
    ? placementRequest.requestType
    : "detail_correction";

  const adviserName = placementRequest.placement.adviser?.name ?? null;

  const statusGroup = requestStatusGroupOf(
    "placement_change",
    placementRequest.status
  );

  const threadResult = await findThreadLink(db, {
    actorId: actorBig,
    subjectId: placementRequest.id,
    subjectType: "placement_request",
  });

  if (Result.isFailure(threadResult)) {
    return Result.fail(threadResult.failure);
  }

  const thread = threadResult.success;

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

  return Result.succeed({
    kind: "detail",
    value: detail,
  } satisfies RequestDetailResolution);
};

const correctionDetailResultFor = async (
  db: DatabaseClient,
  actorBig: bigint,
  correction: Schema.Schema.Type<typeof correctionDetailRowSchema>
) => {
  const statusGroup = requestStatusGroupOf(
    "account_correction",
    correction.status
  );

  const previous = stringRecordOf(storedJsonOf(correction.previousValues));

  const proposed =
    stringRecordOf(storedJsonOf(correction.proposedChanges)) ?? {};

  const threadResult = await findThreadLink(db, {
    actorId: actorBig,
    subjectId: correction.id,
    subjectType: "account_correction",
  });

  if (Result.isFailure(threadResult)) {
    return Result.fail(threadResult.failure);
  }

  const thread = threadResult.success;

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
    statusLabel: requestStatusLabelOf("account_correction", correction.status),
    thread,
    typeLabel: "Account correction",
  };

  return Result.succeed({
    kind: "detail",
    value: detail,
  } satisfies RequestDetailResolution);
};

const readDetailImpl = async (
  db: DatabaseClient,
  input: { actorId: string; slug: string }
) => {
  const actorBig = toBigIntId(input.actorId);

  if (actorBig === null) {
    return Result.succeed(null);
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

  const placementRequestResult =
    placementRequestRow === null
      ? Result.succeed(null)
      : decodeRowResult(placementRequestDetailRowSchema, placementRequestRow);

  if (Result.isFailure(placementRequestResult)) {
    return Result.fail(placementRequestResult.failure);
  }

  const placementRequest = placementRequestResult.success;

  if (placementRequest !== null) {
    return await placementDetailResultFor(db, actorBig, placementRequest);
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

  const correctionResult =
    correctionRow === null
      ? Result.succeed(null)
      : decodeRowResult(correctionDetailRowSchema, correctionRow);

  if (Result.isFailure(correctionResult)) {
    return Result.fail(correctionResult.failure);
  }

  const correction = correctionResult.success;

  if (correction !== null) {
    return await correctionDetailResultFor(db, actorBig, correction);
  }

  const privacy = await db.privacyRequest.findFirst({
    select: { slug: true },
    where: { requesterId: actorBig, slug: input.slug },
  });

  if (privacy !== null) {
    const privacyResult = decodeRowResult(slugRowSchema, privacy);

    if (Result.isFailure(privacyResult)) {
      return Result.fail(privacyResult.failure);
    }

    return Result.succeed({
      kind: "privacy",
      slug: privacyResult.success.slug,
    } satisfies RequestDetailResolution);
  }

  const complaint = await db.companyComplaint.findFirst({
    select: { slug: true },
    where: { complainantId: actorBig, slug: input.slug },
  });

  if (complaint !== null) {
    const complaintResult = decodeRowResult(slugRowSchema, complaint);

    if (Result.isFailure(complaintResult)) {
      return Result.fail(complaintResult.failure);
    }

    return Result.succeed({
      kind: "concern",
      slug: complaintResult.success.slug,
    } satisfies RequestDetailResolution);
  }

  return Result.succeed(null);
};

const readConcernDetailImpl = async (
  db: DatabaseClient,
  input: { actorId: string; slug: string }
) => {
  const actorBig = toBigIntId(input.actorId);

  if (actorBig === null) {
    return Result.succeed(null);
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
    return Result.succeed(null);
  }

  const complaintResult = decodeRowResult(
    complaintDetailRowSchema,
    complaintRow
  );

  if (Result.isFailure(complaintResult)) {
    return Result.fail(complaintResult.failure);
  }

  const complaint = complaintResult.success;

  const [threadResult, urgentContactsResult] = await Promise.all([
    findThreadLink(db, {
      actorId: actorBig,
      subjectId: complaint.id,
      subjectType: "company_complaint",
    }),
    readUrgentContacts(db),
  ]);

  if (Result.isFailure(threadResult)) {
    return Result.fail(threadResult.failure);
  }

  if (Result.isFailure(urgentContactsResult)) {
    return Result.fail(urgentContactsResult.failure);
  }

  const thread = threadResult.success;
  const urgentContacts = urgentContactsResult.success;

  const statusGroup = requestStatusGroupOf("concern", complaint.status);

  return Result.succeed({
    companyName: complaint.company.registeredName,
    createdAt: iso(complaint.createdAt),
    details: complaint.details,
    kind: "concern",
    office: "Company Auditor",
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
  } satisfies ConcernDetail);
};

const readCorrectionPrefillImpl = async (
  db: DatabaseClient,
  actorId: string
) => {
  const actorBig = toBigIntId(actorId);

  if (actorBig === null) {
    return Result.succeed(null);
  }

  const user = await db.user.findFirst({
    select: {
      birthday: true,
      email: true,
      extensionName: true,
      gender: true,
      givenName: true,
      middleName: true,
      role: true,
      staffProfile: { select: { employeeId: true } },
      studentProfile: { select: { studentId: true } },
      surname: true,
    },
    where: {
      archivedAt: null,
      id: actorBig,
      role: { in: [...accountCorrectionRoles] },
    },
  });

  return user === null ? Result.succeed(null) : prefillOfUser(user);
};

const readNewRequestOptionsImpl = async (
  db: DatabaseClient,
  actorId: string
) => {
  const actorBig = toBigIntId(actorId);

  if (actorBig === null) {
    return Result.succeed({
      concernBlockedReason:
        "A concern can be submitted when you have a placement company on record. Contact the OJT office.",
      concernCompanies: [],
      correction: null,
      placement: null,
      urgentContacts: [],
    } satisfies NewRequestOptions);
  }

  const [placementRowInput, user, companyRowInputs, urgentContactsResult] =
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
          role: true,
          staffProfile: { select: { employeeId: true } },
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

  const placementResult =
    placementRowInput === null
      ? Result.succeed(null)
      : decodeRowResult(placementRequestContextRowSchema, placementRowInput);

  if (Result.isFailure(placementResult)) {
    return Result.fail(placementResult.failure);
  }

  const placementRow = placementResult.success;

  const companyRowsResult = Result.all(
    companyRowInputs.map((row) => decodeRowResult(companyOptionRowSchema, row))
  );

  if (Result.isFailure(companyRowsResult)) {
    return Result.fail(companyRowsResult.failure);
  }

  const companyRows = companyRowsResult.success;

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

  const correctionResult =
    user === null ? Result.succeed(null) : prefillOfUser(user);

  if (Result.isFailure(correctionResult)) {
    return Result.fail(correctionResult.failure);
  }

  if (Result.isFailure(urgentContactsResult)) {
    return Result.fail(urgentContactsResult.failure);
  }

  return Result.succeed({
    concernBlockedReason:
      companies.length === 0
        ? "A concern can be submitted when you have a placement company on record. Contact the OJT office."
        : null,
    concernCompanies: companies,
    correction: correctionResult.success,
    placement,
    urgentContacts: urgentContactsResult.success,
  } satisfies NewRequestOptions);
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

  const pendingResult = Result.all(
    pendingForPlacementRows.map((row) =>
      decodeRowResult(pendingPlacementRequestRowSchema, row)
    )
  );

  if (Result.isFailure(pendingResult)) {
    return Result.fail(pendingResult.failure);
  }

  if (
    pendingResult.success.some(
      (existing) =>
        existing.requestType === draft.requestType &&
        existing.reason.trim() === draft.reason
    )
  ) {
    throw requestConflictError(
      "you_already_have_a_pending_request_of_this_type_with_the_same_explanation"
    );
  }

  return Result.succeed(undefined);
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

    const placementResult = decodeRowResult(
      placementForRequestRowSchema,
      placementRow
    );

    if (Result.isFailure(placementResult)) {
      return Result.fail(placementResult.failure);
    }

    const placement = placementResult.success;

    assertPlacementRequestEligible(placement.status, input.draft.requestType);

    const pendingResult = await assertNoPendingPlacementRequest(
      db,
      placement.id,
      input.draft
    );

    if (Result.isFailure(pendingResult)) {
      return Result.fail(pendingResult.failure);
    }

    const previousValues = previousPlacementValuesOf(placement);
    const proposedChanges = proposedPlacementChangesOf(input.draft);

    const createdRow = await db.placementChangeRequest.create({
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

    const requestResult = decodeRowResult(idSlugRowSchema, createdRow);

    if (Result.isFailure(requestResult)) {
      return Result.fail(requestResult.failure);
    }

    const request = requestResult.success;

    const auditEvents: AuditInput[] = [
      {
        action: "placement_request.create",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: { requestType: input.draft.requestType },
        outcome: "done",
        targetId: request.slug,
        targetType: "placement_change_request",
      },
    ];

    const { adviser } = placement;

    if (adviser !== null && adviser.archivedAt === null) {
      const threadResult = await createThreadForSubject(db, {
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

      if (Result.isFailure(threadResult)) {
        return Result.fail(threadResult.failure);
      }

      auditEvents.push(...threadResult.success.auditEvents);
    }

    return Result.succeed(
      audited(
        {
          adviserName: adviser?.name ?? null,
          companyName: placement.company.registeredName,
          slug: request.slug,
          typeLabel: placementChangeTypeLabelOf(input.draft.requestType),
        } satisfies CreatePlacementRequestResult,
        auditEvents
      )
    );
  })();

const activeAuditorManager = (manager: {
  archivedAt: Date | null;
  id: bigint;
  role: string;
  status: string;
}) =>
  manager.archivedAt === null &&
  manager.role === "auditor" &&
  manager.status === "active";

const reviewerForCorrection = async (
  db: DatabaseClient,
  targetUserId: bigint,
  targetRole: "student" | "adviser" | "auditor" | "company_representative"
) => {
  if (targetRole === "company_representative") {
    const representative = await db.companyRepresentative.findFirst({
      orderBy: { id: "asc" },
      select: {
        company: {
          select: {
            assignedManager: {
              select: { archivedAt: true, id: true, role: true, status: true },
            },
          },
        },
      },
      where: { status: "active", userId: targetUserId },
    });

    const manager = representative?.company.assignedManager ?? null;

    if (manager !== null && activeAuditorManager(manager)) {
      return { id: manager.id, role: "auditor" as const };
    }

    const company = await db.company.findFirst({
      orderBy: { id: "asc" },
      select: {
        assignedManager: {
          select: { archivedAt: true, id: true, role: true, status: true },
        },
      },
      where: { assignedManagerId: { not: null }, employerUserId: targetUserId },
    });

    const employerManager = company?.assignedManager ?? null;

    return employerManager !== null && activeAuditorManager(employerManager)
      ? { id: employerManager.id, role: "auditor" as const }
      : null;
  }

  return await db.user.findFirst({
    orderBy: { id: "asc" },
    select: { id: true, role: true },
    where: { archivedAt: null, role: "admin", status: "active" },
  });
};

const createAccountCorrectionImpl = async (
  db: DatabaseClient,
  input: CreateAccountCorrectionInput
) => {
  const actorBig = requireBigInt(
    input.actorId,
    "the_student_record_is_missing"
  );

  const user = await db.user.findFirst({
    select: {
      id: true,
      role: true,
      studentProfile: { select: { id: true } },
    },
    where: {
      archivedAt: null,
      id: actorBig,
      role: { in: [...accountCorrectionRoles] },
    },
  });

  if (user === null) {
    throw requestNotFoundError("student_record_not_found");
  }

  const decodedUserResult = decodeRowResult(correctionActorRowSchema, user);

  if (Result.isFailure(decodedUserResult)) {
    return Result.fail(decodedUserResult.failure);
  }

  const decodedUser = decodedUserResult.success;

  if (
    !isAccountCorrectionRole(decodedUser.role) ||
    decodedUser.role !== input.actorRole
  ) {
    throw requestForbiddenError("action_not_allowed");
  }

  if (decodedUser.role === "student" && decodedUser.studentProfile === null) {
    throw requestNotFoundError("student_record_not_found");
  }

  const reviewer = await reviewerForCorrection(
    db,
    decodedUser.id,
    decodedUser.role
  );

  const createdRow = await db.accountCorrectionRequest.create({
    data: {
      previousValues: input.previousValues,
      proposedChanges: input.proposedChanges,
      reason: input.reason,
      recordVersion: 1,
      requesterId: actorBig,
      reviewerId: reviewer?.id ?? null,
      slug: `account-correction-${randomUUID()}`,
      status: "pending",
      targetUserId: actorBig,
    },
    select: { id: true, slug: true },
  });

  const requestResult = decodeRowResult(idSlugRowSchema, createdRow);

  if (Result.isFailure(requestResult)) {
    return Result.fail(requestResult.failure);
  }

  const request = requestResult.success;

  const auditEvents: AuditInput[] = [
    {
      action: "account_correction_request.create",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { fields: Object.keys(input.proposedChanges) },
      outcome: "done",
      targetId: request.slug,
      targetType: "account_correction_request",
    },
  ];

  if (reviewer !== null) {
    const decodedReviewerResult = decodeRowResult(adminUserRowSchema, reviewer);

    if (Result.isFailure(decodedReviewerResult)) {
      return Result.fail(decodedReviewerResult.failure);
    }

    const decodedReviewer = decodedReviewerResult.success;

    const threadResult = await createThreadForSubject(db, {
      actorId: actorBig,
      actorRole: input.actorRole,
      audienceId: decodedReviewer.id,
      audienceRole: decodedReviewer.role,
      now: input.now,
      subjectId: request.id,
      subjectSlug: request.slug,
      subjectType: "account_correction",
      title: "Account correction",
    });

    if (Result.isFailure(threadResult)) {
      return Result.fail(threadResult.failure);
    }

    auditEvents.push(...threadResult.success.auditEvents);
  }

  return Result.succeed(
    audited(
      { slug: request.slug } satisfies CreateAccountCorrectionResult,
      auditEvents
    )
  );
};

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

    const placementResult = decodeRowResult(idRowSchema, placementRow);

    if (Result.isFailure(placementResult)) {
      return Result.fail(placementResult.failure);
    }

    const placement = placementResult.success;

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

    const complaintResult = decodeRowResult(
      complaintCreatedRowSchema,
      complaintRow
    );

    if (Result.isFailure(complaintResult)) {
      return Result.fail(complaintResult.failure);
    }

    const complaint = complaintResult.success;

    return Result.succeed(
      audited(
        {
          companyName: complaint.company.registeredName,
          slug: complaint.slug,
          subject: complaint.subject,
        } satisfies CreateConcernResult,
        [
          {
            action: "company_complaint.create",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { companyId: input.companyId },
            outcome: "done",
            targetId: complaint.slug,
            targetType: "company_complaint",
          },
        ]
      )
    );
  })();

const withdrawPlacementRequest = async (
  db: DatabaseClient,
  input: { actorId: string; actorRole: string },
  placementRequest: Schema.Schema.Type<typeof withdrawPlacementRowSchema>
) => {
  const updated = await db.placementChangeRequest.updateMany({
    data: { status: "cancelled" },
    where: {
      id: placementRequest.id,
      status: { in: ["pending", "under_review"] },
    },
  });

  if (updated.count === 0) {
    return Result.succeed(
      audited(
        {
          kind: "not_withdrawable",
          requestKind: "placement_change",
          status: placementRequest.status,
        } satisfies WithdrawRepositoryResult,
        []
      )
    );
  }

  return Result.succeed(
    audited(
      {
        kind: "withdrawn",
        requestKind: "placement_change",
        slug: placementRequest.slug,
        subjectLabel: `${placementChangeTypeLabelOf(placementRequest.requestType).toLowerCase()} request for ${placementRequest.placement.company.registeredName}`,
      } satisfies WithdrawRepositoryResult,
      [
        {
          action: "placement_request.withdraw",
          actorId: input.actorId,
          actorRole: input.actorRole,
          outcome: "done",
          targetId: placementRequest.slug,
          targetType: "placement_change_request",
        },
      ]
    )
  );
};

const withdrawCorrectionRequest = async (
  db: DatabaseClient,
  input: { actorId: string; actorRole: string },
  correction: Schema.Schema.Type<typeof withdrawCorrectionRowSchema>
) => {
  const updated = await db.accountCorrectionRequest.updateMany({
    data: { status: "cancelled" },
    where: {
      id: correction.id,
      status: { in: ["pending", "under_review"] },
    },
  });

  if (updated.count === 0) {
    return Result.succeed(
      audited(
        {
          kind: "not_withdrawable",
          requestKind: "account_correction",
          status: correction.status,
        } satisfies WithdrawRepositoryResult,
        []
      )
    );
  }

  return Result.succeed(
    audited(
      {
        kind: "withdrawn",
        requestKind: "account_correction",
        slug: correction.slug,
        subjectLabel: "account correction request",
      } satisfies WithdrawRepositoryResult,
      [
        {
          action: "account_correction_request.withdraw",
          actorId: input.actorId,
          actorRole: input.actorRole,
          outcome: "done",
          targetId: correction.slug,
          targetType: "account_correction_request",
        },
      ]
    )
  );
};

const withdrawPlacementResultFor = async (
  db: DatabaseClient,
  input: { actorId: string; actorRole: string },
  placementRequest: Schema.Schema.Type<typeof withdrawPlacementRowSchema>
) => {
  if (!canWithdrawRequest("placement_change", placementRequest.status)) {
    return Result.succeed(
      audited(
        {
          kind: "not_withdrawable",
          requestKind: "placement_change",
          status: placementRequest.status,
        } satisfies WithdrawRepositoryResult,
        []
      )
    );
  }

  return await withdrawPlacementRequest(db, input, placementRequest);
};

const withdrawCorrectionResultFor = async (
  db: DatabaseClient,
  input: { actorId: string; actorRole: string },
  correction: Schema.Schema.Type<typeof withdrawCorrectionRowSchema>
) => {
  if (!canWithdrawRequest("account_correction", correction.status)) {
    return Result.succeed(
      audited(
        {
          kind: "not_withdrawable",
          requestKind: "account_correction",
          status: correction.status,
        } satisfies WithdrawRepositoryResult,
        []
      )
    );
  }

  return await withdrawCorrectionRequest(db, input, correction);
};

const withdrawRequestImpl = async (
  db: DatabaseClient,
  input: { actorId: string; actorRole: string; slug: string }
) => {
  const actorBig = toBigIntId(input.actorId);

  if (actorBig === null) {
    return Result.succeed(
      audited({ kind: "not_found" } satisfies WithdrawRepositoryResult, [])
    );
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

  const placementRequestResult =
    placementRequestRow === null
      ? Result.succeed(null)
      : decodeRowResult(withdrawPlacementRowSchema, placementRequestRow);

  if (Result.isFailure(placementRequestResult)) {
    return Result.fail(placementRequestResult.failure);
  }

  const placementRequest = placementRequestResult.success;

  if (placementRequest !== null) {
    return await withdrawPlacementResultFor(db, input, placementRequest);
  }

  const correctionRow = await db.accountCorrectionRequest.findFirst({
    select: { id: true, slug: true, status: true },
    where: {
      OR: [{ requesterId: actorBig }, { targetUserId: actorBig }],
      slug: input.slug,
    },
  });

  const correctionResult =
    correctionRow === null
      ? Result.succeed(null)
      : decodeRowResult(withdrawCorrectionRowSchema, correctionRow);

  if (Result.isFailure(correctionResult)) {
    return Result.fail(correctionResult.failure);
  }

  const correction = correctionResult.success;

  if (correction !== null) {
    return await withdrawCorrectionResultFor(db, input, correction);
  }

  const privacy = await db.privacyRequest.findFirst({
    select: { status: true },
    where: { requesterId: actorBig, slug: input.slug },
  });

  if (privacy !== null) {
    const privacyResult = decodeRowResult(withdrawPrivacyRowSchema, privacy);

    if (Result.isFailure(privacyResult)) {
      return Result.fail(privacyResult.failure);
    }

    return Result.succeed(
      audited(
        {
          kind: "not_withdrawable",
          requestKind: "privacy",
          status: privacyResult.success.status,
        } satisfies WithdrawRepositoryResult,
        []
      )
    );
  }

  const complaint = await db.companyComplaint.findFirst({
    select: { status: true },
    where: { complainantId: actorBig, slug: input.slug },
  });

  if (complaint !== null) {
    const complaintResult = decodeRowResult(
      withdrawComplaintRowSchema,
      complaint
    );

    if (Result.isFailure(complaintResult)) {
      return Result.fail(complaintResult.failure);
    }

    return Result.succeed(
      audited(
        {
          kind: "not_withdrawable",
          requestKind: "concern",
          status: complaintResult.success.status,
        } satisfies WithdrawRepositoryResult,
        []
      )
    );
  }

  return Result.succeed(
    audited({ kind: "not_found" } satisfies WithdrawRepositoryResult, [])
  );
};

const reviewTargetRolesByRole: Record<"admin" | "auditor", UserRole[]> = {
  admin: ["student", "adviser", "auditor"],
  auditor: ["company_representative"],
};

const reviewTargetRoles = (role: "admin" | "auditor") =>
  reviewTargetRolesByRole[role];

interface CorrectionReviewerRow {
  readonly archivedAt: Date | null;
  readonly id: bigint;
  readonly role: string;
  readonly status: string;
}

interface CorrectionUser {
  readonly birthday: Date | null;
  readonly email: string;
  readonly extensionName: string | null;
  readonly gender: string | null;
  readonly givenName: string;
  readonly id: bigint;
  readonly middleName: string | null;
  readonly role: UserRole;
  readonly staffProfile: { readonly employeeId: string | null } | null;
  readonly studentProfile: { readonly studentId: string } | null;
  readonly surname: string;
  readonly updatedAt: Date;
}

interface CorrectionReviewRow {
  readonly id: bigint;
  readonly newEmailVerifiedAt: Date | null;
  readonly previousValues: Prisma.JsonValue | null;
  readonly proposedChanges: Prisma.JsonValue;
  readonly reason: string;
  readonly recordVersion: number;
  readonly requesterId: bigint;
  readonly reviewer: CorrectionReviewerRow | null;
  readonly reviewerId: bigint | null;
  readonly slug: string;
  readonly status: string;
  readonly targetUser: CorrectionUser & {
    readonly name: string;
  };
  readonly targetUserId: bigint;
}

const activeReviewActor = async (
  db: DatabaseClient,
  id: bigint,
  role: "admin" | "auditor"
) =>
  await db.user.findFirst({
    select: { id: true },
    where: { archivedAt: null, id, role, status: "active" },
  });

const activeAssignedReviewer = (
  reviewer: CorrectionReviewerRow | null,
  role: "admin" | "auditor"
) =>
  reviewer !== null &&
  reviewer.archivedAt === null &&
  reviewer.role === role &&
  reviewer.status === "active";

const activeCompanyManagerIds = async (
  db: DatabaseClient,
  targetUserId: bigint
) => {
  const companies = await db.company.findMany({
    select: { assignedManagerId: true },
    where: {
      assignedManager: { archivedAt: null, role: "auditor", status: "active" },
      OR: [
        { employerUserId: targetUserId },
        { companyRepresentatives: { some: { userId: targetUserId } } },
      ],
    },
  });

  return companies.flatMap((company) =>
    company.assignedManagerId === null ? [] : [company.assignedManagerId]
  );
};

const assignedReviewerAllows = (
  row: CorrectionReviewRow,
  actorId: bigint,
  role: "admin" | "auditor"
) => {
  const assigned = row.reviewer;

  return (
    assigned === null ||
    !activeAssignedReviewer(assigned, role) ||
    assigned.id === actorId
  );
};

const correctionReviewerAllowed = async (
  db: DatabaseClient,
  row: CorrectionReviewRow,
  actorId: bigint,
  role: "admin" | "auditor"
) => {
  if (row.requesterId === actorId || row.targetUserId === actorId) {
    return false;
  }

  if (!reviewTargetRoles(role).includes(row.targetUser.role)) {
    return false;
  }

  if (role === "admin") {
    return assignedReviewerAllows(row, actorId, role);
  }

  const managers = await activeCompanyManagerIds(db, row.targetUserId);

  if (managers.length > 0) {
    return managers.includes(actorId);
  }

  return assignedReviewerAllows(row, actorId, role);
};

const identityValues = (user: CorrectionUser) => ({
  studentId: user.studentProfile?.studentId ?? "",
  employeeId: user.staffProfile?.employeeId ?? "",
  givenName: user.givenName,
  surname: user.surname,
  middleName: user.middleName ?? "",
  extensionName: user.extensionName ?? "",
  birthday: dateOnlyOrNull(user.birthday) ?? "",
  gender: user.gender ?? "",
  email: user.email,
});

const applyCorrection = async (
  db: DatabaseClient,
  user: CorrectionUser,
  proposed: Record<string, string>
) => {
  const values = { ...identityValues(user), ...proposed };

  const fullName = [
    values.givenName,
    values.middleName,
    values.surname,
    values.extensionName,
  ]
    .filter(Boolean)
    .join(" ");

  const data: Prisma.UserUpdateInput = {
    givenName: values.givenName,
    surname: values.surname,
    middleName: values.middleName || null,
    extensionName: values.extensionName || null,
    name: fullName,
    gender: values.gender || null,
    birthday: values.birthday.length > 0 ? new Date(values.birthday) : null,
  };

  if (proposed["email"] !== undefined) {
    data.email = proposed["email"];
    data.emailVerified = true;
  }

  if (proposed["studentId"] !== undefined) {
    data.studentProfile = { update: { studentId: proposed["studentId"] } };
  }

  await db.user.update({
    where: { id: user.id, updatedAt: user.updatedAt },
    data,
  });

  if (proposed["employeeId"] !== undefined) {
    const employeeId = proposed["employeeId"].trim();

    await db.staffProfile.upsert({
      create: {
        employeeId: employeeId.length > 0 ? employeeId : null,
        slug: `staff-${randomUUID()}`,
        userId: user.id,
      },
      update: { employeeId: employeeId.length > 0 ? employeeId : null },
      where: { userId: user.id },
    });
  }

  const proposedEmail = proposed["email"];

  const nameChanged = [
    "givenName",
    "middleName",
    "surname",
    "extensionName",
  ].some((field) => proposed[field] !== undefined);

  const profileData: Prisma.CompanyRepresentativeUpdateManyMutationInput = {};

  if (proposedEmail !== undefined) {
    profileData.email = proposedEmail;
  }

  if (nameChanged) {
    profileData.fullName = fullName;
  }

  if (
    user.role === "company_representative" &&
    (proposedEmail !== undefined || nameChanged)
  ) {
    await db.companyRepresentative.updateMany({
      data: profileData,
      where: { userId: user.id },
    });
  }

  if (proposedEmail !== undefined) {
    await db.session.deleteMany({ where: { userId: user.id } });
  }
};

const correctionApprovalMatchesCurrent = (
  user: CorrectionUser,
  proposed: Record<string, string>,
  previous: Record<string, string>
) => {
  const current = new Map(Object.entries(identityValues(user)));

  return (
    Object.keys(proposed).length > 0 &&
    Object.keys(proposed).every(
      (key) => current.has(key) && current.get(key) === previous[key]
    )
  );
};

const reviewUnavailable = () =>
  Result.succeed(
    audited<ReviewOutcome>(
      { noticeEmail: null, result: "unavailable", verification: null },
      []
    )
  );

const findReviewableCorrection = async (
  db: DatabaseClient,
  id: bigint,
  input: ReviewCorrectionInput
) => {
  const actor = await activeReviewActor(db, id, input.role);

  if (actor === null) {
    return null;
  }

  const row = await db.accountCorrectionRequest.findFirst({
    include: {
      reviewer: {
        select: { archivedAt: true, id: true, role: true, status: true },
      },
      targetUser: {
        include: { staffProfile: true, studentProfile: true },
      },
    },
    where: {
      requesterId: { not: id },
      slug: input.slug,
      status: { in: ["pending", "under_review"] },
      targetUserId: { not: id },
      targetUser: { role: { in: reviewTargetRoles(input.role) } },
    },
  });

  if (
    row === null ||
    !(await correctionReviewerAllowed(db, row, id, input.role))
  ) {
    return null;
  }

  return row;
};

const requestCorrectionVerification = async (
  db: DatabaseClient,
  id: bigint,
  input: ReviewCorrectionInput,
  row: CorrectionReviewRow,
  proposed: Record<string, string>
) => {
  const email = proposed["email"]?.trim() ?? "";

  if (email.length === 0) {
    return null;
  }

  const claimed = await db.accountCorrectionRequest.updateMany({
    data: { recordVersion: { increment: 1 }, reviewerId: id },
    where: {
      id: row.id,
      recordVersion: row.recordVersion,
      status: { in: ["pending", "under_review"] },
    },
  });

  if (claimed.count === 0) {
    return null;
  }

  const issued = createCorrectionEmailVerification({
    email,
    now: input.now,
    requestId: String(row.id),
  });

  await db.verification.deleteMany({
    where: {
      identifier: { startsWith: correctionEmailIdentifierPrefix },
      value: String(row.id),
    },
  });

  await db.verification.create({ data: issued.record });

  return audited<ReviewOutcome>(
    {
      noticeEmail: null,
      result: "verification_required",
      verification: issued.verification,
    },
    [
      {
        actorId: input.actorId,
        actorRole: input.role,
        action: "account_correction_request.email_verification_requested",
        outcome: "done",
        reason: input.reason,
        targetType: "account_correction_request",
        targetId: row.slug,
        metadata: { fields: ["email"] },
      },
    ]
  );
};

const correctionDecisionTitle = (decision: ReviewCorrectionInput["decision"]) =>
  decision === "under_review"
    ? "Account correction needs clarification"
    : `Account correction ${decision}`;

const finalizeCorrectionReview = async (
  db: DatabaseClient,
  id: bigint,
  input: ReviewCorrectionInput,
  row: CorrectionReviewRow,
  user: CorrectionUser,
  proposed: Record<string, string>
) => {
  const approve = input.decision === "approved";

  const data: Prisma.AccountCorrectionRequestUncheckedUpdateManyInput = {
    status: input.decision,
    reviewReason: input.reason,
    reviewedAt: input.now,
    reviewerId: id,
    recordVersion: { increment: 1 },
  };

  if (approve) {
    data.appliedValues = proposed;
  }

  const updated = await db.accountCorrectionRequest.updateMany({
    where: {
      id: row.id,
      recordVersion: row.recordVersion,
      status: { in: ["pending", "under_review"] },
    },
    data,
  });

  if (updated.count === 0) {
    return false;
  }

  if (approve) {
    await applyCorrection(db, user, proposed);
  }

  if (input.decision !== "under_review") {
    await db.verification.deleteMany({
      where: {
        identifier: { startsWith: correctionEmailIdentifierPrefix },
        value: String(row.id),
      },
    });
  }

  await db.notification.create({
    data: {
      slug: randomUUID(),
      recipientId: user.id,
      notificationType: "correction_request",
      subjectType: "account_correction",
      subjectId: row.id,
      subjectSlug: row.slug,
      title: correctionDecisionTitle(input.decision),
      body: input.reason,
    },
  });

  return true;
};

const reviewCorrection = async (
  db: DatabaseClient,
  input: ReviewCorrectionInput
) => {
  const id = toBigIntId(input.actorId);

  if (id === null) {
    return reviewUnavailable();
  }

  const row = await findReviewableCorrection(db, id, input);

  if (row === null) {
    return reviewUnavailable();
  }

  const user = row.targetUser;
  const proposed = stringRecordOf(storedJsonOf(row.proposedChanges)) ?? {};
  const previous = stringRecordOf(storedJsonOf(row.previousValues)) ?? {};
  const approve = input.decision === "approved";

  if (approve && !correctionApprovalMatchesCurrent(user, proposed, previous)) {
    return reviewUnavailable();
  }

  if (approve && proposed["email"] !== undefined && !row.newEmailVerifiedAt) {
    const verification = await requestCorrectionVerification(
      db,
      id,
      input,
      row,
      proposed
    );

    return verification === null
      ? reviewUnavailable()
      : Result.succeed(verification);
  }

  const finalized = await finalizeCorrectionReview(
    db,
    id,
    input,
    row,
    user,
    proposed
  );

  if (!finalized) {
    return reviewUnavailable();
  }

  const noticeEmail =
    approve && proposed["email"] !== undefined ? proposed["email"] : user.email;

  return Result.succeed(
    audited<ReviewOutcome>(
      { noticeEmail, result: input.decision, verification: null },
      [
        {
          actorId: input.actorId,
          actorRole: input.role,
          action: `account_correction_request.${input.decision}`,
          outcome: "done",
          reason: input.reason,
          targetType: "account_correction_request",
          targetId: row.slug,
          metadata: { fields: Object.keys(proposed) },
        },
      ]
    )
  );
};

const verifyCorrectionEmailImpl = async (
  db: DatabaseClient,
  input: VerifyCorrectionEmailInput
) => {
  const token = input.token.trim();

  if (!isCorrectionEmailToken(token)) {
    return Result.succeed(audited(false, []));
  }

  const identifier = correctionEmailIdentifierFor(token);

  const match = await db.verification.findFirst({
    select: { id: true, value: true },
    where: { expiresAt: { gt: input.now }, identifier },
  });

  if (match === null) {
    return Result.succeed(audited(false, []));
  }

  const requestId = toBigIntId(match.value);

  if (requestId === null) {
    return Result.succeed(audited(false, []));
  }

  const row = await db.accountCorrectionRequest.findFirst({
    include: { targetUser: true },
    where: { id: requestId },
  });

  if (
    row === null ||
    (row.status !== "pending" && row.status !== "under_review") ||
    row.newEmailVerifiedAt !== null
  ) {
    return Result.succeed(audited(false, []));
  }

  const proposed = stringRecordOf(storedJsonOf(row.proposedChanges)) ?? {};
  const previous = stringRecordOf(storedJsonOf(row.previousValues)) ?? {};
  const email = proposed["email"]?.trim() ?? "";

  if (
    email.length === 0 ||
    row.targetUser.email === email ||
    (previous["email"] !== undefined &&
      row.targetUser.email !== previous["email"])
  ) {
    return Result.succeed(audited(false, []));
  }

  const updated = await db.accountCorrectionRequest.updateMany({
    data: { newEmailVerifiedAt: input.now, recordVersion: { increment: 1 } },
    where: {
      id: row.id,
      newEmailVerifiedAt: null,
      status: { in: ["pending", "under_review"] },
    },
  });

  if (updated.count === 0) {
    return Result.succeed(audited(false, []));
  }

  await db.verification.deleteMany({
    where: {
      identifier: { startsWith: correctionEmailIdentifierPrefix },
      value: String(row.id),
    },
  });

  return Result.succeed(
    audited(true, [
      {
        actorId: String(row.targetUserId),
        actorRole: row.targetUser.role,
        action: "account_correction_request.email_verified",
        outcome: "done",
        targetType: "account_correction_request",
        targetId: row.slug,
        metadata: { fields: ["email"] },
      },
    ])
  );
};

const createRequestsRepositoryFor = (db: DatabaseClient) =>
  ({
    createAccountCorrection: (input) =>
      dbResultCall(
        "could_not_submit_the_correction_request",
        async () => await createAccountCorrectionImpl(db, input)
      ),
    createConcern: (input) =>
      dbResultCall(
        "could_not_submit_the_concern",
        async () => await createConcernImpl(db, input)
      ),
    createPlacementRequest: (input) =>
      dbResultCall(
        "could_not_submit_the_placement_request",
        async () => await createPlacementRequestImpl(db, input)
      ),
    reviewAccountCorrection: (input) =>
      dbResultCall(
        "could_not_submit_the_correction_request",
        async () => await reviewCorrection(db, input)
      ),
    verifyCorrectionEmail: (input) =>
      dbResultCall(
        "could_not_verify_the_email_address",
        async () => await verifyCorrectionEmailImpl(db, input)
      ),
    listAssignedCorrections: (input) =>
      dbResultCall("could_not_read_your_requests", async () => {
        const id = toBigIntId(input.actorId);

        if (id === null) {
          return Result.succeed([]);
        }

        const actor = await activeReviewActor(db, id, input.role);

        if (actor === null) {
          return Result.succeed([]);
        }

        const rows = await db.accountCorrectionRequest.findMany({
          include: {
            reviewer: {
              select: {
                archivedAt: true,
                id: true,
                role: true,
                status: true,
              },
            },
            targetUser: {
              include: { staffProfile: true, studentProfile: true },
            },
          },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          where: {
            requesterId: { not: id },
            status: { in: ["pending", "under_review"] },
            targetUserId: { not: id },
            targetUser: { role: { in: reviewTargetRoles(input.role) } },
          },
        });

        const decisions = await Promise.all(
          rows.map(async (row) => ({
            allowed: await correctionReviewerAllowed(db, row, id, input.role),
            row,
          }))
        );

        const authorized = decisions
          .filter((decision) => decision.allowed)
          .map((decision) => decision.row);

        return Result.all(
          authorized.map((row) =>
            Result.map(
              decodeRowResult(correctionListRowSchema, row),
              (item) => ({
                name: row.targetUser.name,
                reason: row.reason,
                slug: item.slug,
                createdAt: item.createdAt.toISOString(),
                changes: correctionChangesOf(
                  stringRecordOf(storedJsonOf(item.previousValues)),
                  stringRecordOf(storedJsonOf(item.proposedChanges)) ?? {}
                ),
              })
            )
          )
        );
      }),
    listOwnRequests: (input) =>
      dbResultCall(
        "could_not_read_your_requests",
        async () => await listOwnRequestRows(db, input.actorId)
      ),
    readConcernDetail: (input) =>
      dbResultCall(
        "could_not_read_the_concern",
        async () => await readConcernDetailImpl(db, input)
      ),
    readCorrectionPrefill: (input) =>
      dbResultCall(
        "could_not_read_your_account_record",
        async () => await readCorrectionPrefillImpl(db, input.actorId)
      ),
    readDetail: (input) =>
      dbResultCall<RequestDetailResolution | null>(
        "could_not_read_the_request",
        async () => await readDetailImpl(db, input)
      ),
    readNewRequestOptions: (input) =>
      dbResultCall(
        "could_not_load_the_request_options",
        async () => await readNewRequestOptionsImpl(db, input.actorId)
      ),
    readPlacementContext: (input) => {
      const reason = "could_not_read_your_placement";
      const actorBig = toBigIntId(input.actorId);

      if (actorBig === null) {
        return Effect.succeed(null);
      }

      return Effect.flatMap(
        Effect.tryPromise({
          catch: (cause: unknown) => asRequestError(cause, reason),
          try: async () =>
            await db.placement.findFirst({
              orderBy: { confirmedAt: "desc" },
              select: { id: true, status: true },
              where: {
                status: { in: [...ongoingPlacementStatuses] },
                studentId: actorBig,
              },
            }),
        }),
        (placementRow) =>
          placementRow === null
            ? Effect.succeed(null)
            : Effect.map(
                decodeRowEffect(
                  placementContextRowSchema,
                  placementRow,
                  (cause) => asRequestError(cause, reason)
                ),
                (placement) =>
                  ({
                    placementId: String(placement.id),
                    status: placement.status,
                  }) satisfies PlacementContextRecord
              )
      );
    },
    withdrawRequest: (input) =>
      dbResultCall<AuditOutcome<WithdrawRepositoryResult>>(
        "could_not_withdraw_the_request",
        async () => await withdrawRequestImpl(db, input)
      ),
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
    reviewAccountCorrection: (input) =>
      runOnRepository((repo) => repo.reviewAccountCorrection(input)),
    verifyCorrectionEmail: (input) =>
      runOnRepository((repo) => repo.verifyCorrectionEmail(input)),
    listAssignedCorrections: (input) =>
      runOnRepository((repo) => repo.listAssignedCorrections(input)),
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
