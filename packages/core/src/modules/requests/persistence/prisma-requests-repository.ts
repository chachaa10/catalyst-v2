import { randomUUID } from "node:crypto";

import { and, or } from "@catalyst-v2/db";
import type { ThreadSubjectType, UserRole } from "@catalyst-v2/db/enums";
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
  parseStudentEmailChangeVerification,
  studentEmailChangeVerificationPrefix,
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
  settingValueRowSchema,
  slugRowSchema,
  threadLinkRowSchema,
  threadRowSchema,
  withdrawComplaintRowSchema,
  withdrawCorrectionRowSchema,
  withdrawPlacementRowSchema,
} from "./requests-row-schemas";

type TransactionClient = DatabaseClient;

type ThreadClient = Pick<DatabaseClient, "orm">;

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

const storedJsonOf = (value: Parameters<typeof decodeRowResult>[1]) =>
  Schema.is(Schema.Json)(value) ? value : undefined;

const isoOrNull = (value: Date | null) =>
  value === null ? null : value.toISOString();

const dateOnlyOrNull = (value: Date | string | null) => {
  if (value === null) {
    return null;
  }

  return Schema.is(Schema.String)(value)
    ? value.slice(0, 10)
    : value.toISOString().slice(0, 10);
};

const asDate = (value: string | Date | null | undefined) => {
  if (value === null || value === undefined) {
    return null;
  }

  return value instanceof Date ? value : new Date(value);
};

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
  const thread = await client.orm.public.CommunicationThread.where((x) =>
    and(
      x.subjectId.eq(input.subjectId),
      x.subjectType.eq(input.subjectType),
      x.threadParticipants.some((participant) =>
        participant.userId.eq(input.actorId)
      )
    )
  )
    .select("slug", "status")
    .orderBy([(x) => x.createdAt.asc()])
    .first();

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

  const threads = await db.orm.public.CommunicationThread.where((x) =>
    and(
      or(
        ...keys.map((key) =>
          and(x.subjectId.eq(key.subjectId), x.subjectType.eq(key.subjectType))
        )
      ),
      x.threadParticipants.some((participant) => participant.userId.eq(actorId))
    )
  )
    .select("slug", "status", "subjectId", "subjectType")
    .orderBy([(x) => x.createdAt.asc()])
    .all();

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
  const thread = await db.orm.public.CommunicationThread.select("slug").create({
    createdById: input.actorId,
    slug: `inbox-${randomUUID()}`,
    status: "open",
    subjectId: input.subjectId,
    subjectSlug: input.subjectSlug,
    subjectType: input.subjectType,
    threadParticipants: (participants) =>
      participants.create([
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
      ]),
    title: input.title,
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
  birthday: Date | string | null;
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
  Result.map(
    decodeRowResult(prefillUserRowSchema, {
      ...userInput,
      birthday: asDate(userInput.birthday),
    }),
    (user) => {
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
    }
  );

const readUrgentContacts = async (db: DatabaseClient) => {
  const settings = await db.orm.public.SystemSetting.where((x) =>
    x.settingKey.in([...urgentContactKeys])
  )
    .select("settingValue")
    .all();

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

  const [placementRowInputs, correctionRowInputs, complaintRowInputs] =
    await Promise.all([
      db.orm.public.PlacementChangeRequest.where((x) =>
        x.placement.some((placement) => placement.studentId.eq(actorBig))
      )
        .select("createdAt", "id", "requestType", "slug", "status")
        .include("placement", (placement) =>
          placement
            .select("positionTitle")
            .include("adviser", (adviser) => adviser.select("name"))
            .include("company", (company) => company.select("registeredName"))
        )
        .orderBy([(x) => x.createdAt.desc()])
        .all(),
      db.orm.public.AccountCorrectionRequest.where((x) =>
        or(x.requesterId.eq(actorBig), x.targetUserId.eq(actorBig))
      )
        .select(
          "createdAt",
          "id",
          "previousValues",
          "proposedChanges",
          "slug",
          "status"
        )
        .orderBy([(x) => x.createdAt.desc()])
        .all(),
      db.orm.public.CompanyComplaint.where({ complainantId: actorBig })
        .select("createdAt", "id", "slug", "status", "subject")
        .include("company", (company) => company.select("registeredName"))
        .orderBy([(x) => x.createdAt.desc()])
        .all(),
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
    complaintRows: Result.all(
      complaintRowInputs.map((row) =>
        decodeRowResult(complaintListRowSchema, row)
      )
    ),
  });

  if (Result.isFailure(decodedRowsResult)) {
    return Result.fail(decodedRowsResult.failure);
  }

  const { placementRows, correctionRows, complaintRows } =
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

  const placementRequestRow = await db.orm.public.PlacementChangeRequest.where(
    (x) =>
      and(
        x.slug.eq(input.slug),
        x.placement.some((placement) => placement.studentId.eq(actorBig))
      )
  )
    .select(
      "createdAt",
      "decidedAt",
      "id",
      "previousValues",
      "proposedChanges",
      "reason",
      "requestType",
      "reviewReason",
      "slug",
      "status"
    )
    .include("placement", (placement) =>
      placement
        .select(
          "officialCompletionDate",
          "officialStartDate",
          "positionTitle",
          "requiredHoursSnapshot",
          "schedule",
          "status"
        )
        .include("adviser", (adviser) => adviser.select("name"))
        .include("company", (company) => company.select("registeredName"))
        .include("timeRecords", (records) =>
          records.where({ status: "approved" }).select("renderedMinutes")
        )
    )
    .first();

  const placementRequestResult =
    placementRequestRow === null || placementRequestRow.placement === null
      ? Result.succeed(null)
      : decodeRowResult(placementRequestDetailRowSchema, {
          ...placementRequestRow,
          placement: {
            ...placementRequestRow.placement,
            officialCompletionDate: asDate(
              placementRequestRow.placement.officialCompletionDate
            ),
            officialStartDate: asDate(
              placementRequestRow.placement.officialStartDate
            ),
          },
        });

  if (Result.isFailure(placementRequestResult)) {
    return Result.fail(placementRequestResult.failure);
  }

  const placementRequest = placementRequestResult.success;

  if (placementRequest !== null) {
    return await placementDetailResultFor(db, actorBig, placementRequest);
  }

  const correctionRow = await db.orm.public.AccountCorrectionRequest.where(
    (x) =>
      and(
        x.slug.eq(input.slug),
        or(x.requesterId.eq(actorBig), x.targetUserId.eq(actorBig))
      )
  )
    .select(
      "createdAt",
      "id",
      "previousValues",
      "proposedChanges",
      "reason",
      "reviewReason",
      "reviewedAt",
      "slug",
      "status"
    )
    .include("evidenceFile", (file) =>
      file.select("mimeType", "originalFilename", "sizeBytes", "slug")
    )
    .first();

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

  const complaint = await db.orm.public.CompanyComplaint.where({
    complainantId: actorBig,
    slug: input.slug,
  })
    .select("slug")
    .first();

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

  const complaintRow = await db.orm.public.CompanyComplaint.where({
    complainantId: actorBig,
    slug: input.slug,
  })
    .select(
      "createdAt",
      "details",
      "id",
      "resolutionReason",
      "resolvedAt",
      "slug",
      "status",
      "subject"
    )
    .include("company", (company) => company.select("registeredName"))
    .include("placement", (placement) => placement.select("positionTitle"))
    .first();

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

  const user = await db.orm.public.User.where((x) =>
    and(
      x.archivedAt.eq(null),
      x.id.eq(actorBig),
      x.role.in([...accountCorrectionRoles])
    )
  )
    .select(
      "birthday",
      "email",
      "extensionName",
      "gender",
      "givenName",
      "middleName",
      "role",
      "surname"
    )
    .include("staffProfile", (profile) => profile.select("employeeId"))
    .include("studentProfile", (profile) => profile.select("studentId"))
    .first();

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
      db.orm.public.Placement.where((x) =>
        and(
          x.studentId.eq(actorBig),
          x.status.in([...ongoingPlacementStatuses])
        )
      )
        .select(
          "officialStartDate",
          "positionTitle",
          "requiredHoursSnapshot",
          "status"
        )
        .include("adviser", (adviser) => adviser.select("name"))
        .include("company", (company) => company.select("registeredName"))
        .include("timeRecords", (records) =>
          records.where({ status: "approved" }).select("renderedMinutes")
        )
        .orderBy([(x) => x.confirmedAt.desc()])
        .first(),
      db.orm.public.User.where({
        archivedAt: null,
        id: actorBig,
        role: "student",
      })
        .select(
          "birthday",
          "email",
          "extensionName",
          "gender",
          "givenName",
          "middleName",
          "role",
          "surname"
        )
        .include("staffProfile", (profile) => profile.select("employeeId"))
        .include("studentProfile", (profile) => profile.select("studentId"))
        .first(),
      db.orm.public.Placement.where({ studentId: actorBig })
        .include("company", (company) => company.select("id", "registeredName"))
        .orderBy([(x) => x.confirmedAt.desc()])
        .all(),
      readUrgentContacts(db),
    ]);

  const placementResult =
    placementRowInput === null
      ? Result.succeed(null)
      : decodeRowResult(placementRequestContextRowSchema, {
          ...placementRowInput,
          officialStartDate: asDate(placementRowInput.officialStartDate),
        });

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
  const pendingForPlacementRows =
    await db.orm.public.PlacementChangeRequest.where((x) =>
      and(
        x.placementId.eq(placementId),
        x.status.in(["pending", "under_review"])
      )
    )
      .select("reason", "requestType")
      .all();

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
  readonly officialCompletionDate: Date | string | null;
  readonly officialStartDate: Date | string | null;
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

    const placementRow = await db.orm.public.Placement.where({
      id: placementBig,
      studentId: actorBig,
    })
      .select(
        "id",
        "officialCompletionDate",
        "officialStartDate",
        "positionTitle",
        "schedule",
        "status"
      )
      .include("adviser", (adviser) =>
        adviser.select("archivedAt", "id", "name", "role")
      )
      .include("company", (company) => company.select("registeredName"))
      .first();

    if (placementRow === null) {
      throw requestConflictError(
        "your_placement_is_not_available_for_this_request"
      );
    }

    const placementResult = decodeRowResult(placementForRequestRowSchema, {
      ...placementRow,
      officialCompletionDate: asDate(placementRow.officialCompletionDate),
      officialStartDate: asDate(placementRow.officialStartDate),
    });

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

    const createdRow = await db.orm.public.PlacementChangeRequest.select(
      "id",
      "slug"
    ).create({
      placementId: placement.id,
      previousValues,
      proposedChanges,
      reason: input.draft.reason,
      requestType: input.draft.requestType,
      requestedById: actorBig,
      slug: `placement-request-${randomUUID()}`,
      status: "pending",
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
    const representative = await db.orm.public.CompanyRepresentative.where({
      status: "active",
      userId: targetUserId,
    })
      .include("company", (company) =>
        company.include("assignedManager", (manager) =>
          manager.select("archivedAt", "id", "role", "status")
        )
      )
      .orderBy([(x) => x.id.asc()])
      .first();

    const manager = representative?.company?.assignedManager ?? null;

    if (manager !== null && activeAuditorManager(manager)) {
      return { id: manager.id, role: "auditor" as const };
    }

    const company = await db.orm.public.Company.where((x) =>
      and(x.employerUserId.eq(targetUserId), x.assignedManagerId.neq(null))
    )
      .include("assignedManager", (assignedManager) =>
        assignedManager.select("archivedAt", "id", "role", "status")
      )
      .orderBy([(x) => x.id.asc()])
      .first();

    const employerManager = company?.assignedManager ?? null;

    return employerManager !== null && activeAuditorManager(employerManager)
      ? { id: employerManager.id, role: "auditor" as const }
      : null;
  }

  return await db.orm.public.User.where({
    archivedAt: null,
    role: "admin",
    status: "active",
  })
    .select("id", "role")
    .orderBy([(x) => x.id.asc()])
    .first();
};

const createAccountCorrectionImpl = async (
  db: DatabaseClient,
  input: CreateAccountCorrectionInput
) => {
  const actorBig = requireBigInt(
    input.actorId,
    "the_student_record_is_missing"
  );

  const user = await db.orm.public.User.where((x) =>
    and(
      x.archivedAt.eq(null),
      x.id.eq(actorBig),
      x.role.in([...accountCorrectionRoles])
    )
  )
    .select("id", "role")
    .include("studentProfile", (profile) => profile.select("id"))
    .first();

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

  const createdRow = await db.orm.public.AccountCorrectionRequest.select(
    "id",
    "slug"
  ).create({
    previousValues: input.previousValues,
    proposedChanges: input.proposedChanges,
    reason: input.reason,
    recordVersion: 1,
    requesterId: actorBig,
    reviewerId: reviewer?.id ?? null,
    slug: `account-correction-${randomUUID()}`,
    status: "pending",
    targetUserId: actorBig,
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

    const placementRow = await db.orm.public.Placement.where({
      companyId: companyBig,
      studentId: actorBig,
    })
      .select("id")
      .orderBy([(x) => x.confirmedAt.desc()])
      .first();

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

    const complaintRow = await db.orm.public.CompanyComplaint.select(
      "slug",
      "subject"
    )
      .include("company", (company) => company.select("registeredName"))
      .create({
        companyId: companyBig,
        complainantId: actorBig,
        details: input.details,
        placementId: placement.id,
        slug: `concern-${randomUUID()}`,
        status: "submitted",
        subject: input.subject,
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
  const updated = await db.orm.public.PlacementChangeRequest.where((x) =>
    and(x.id.eq(placementRequest.id), x.status.in(["pending", "under_review"]))
  ).updateAndCount({ status: "cancelled" });

  if (updated === 0) {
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
  const updated = await db.orm.public.AccountCorrectionRequest.where((x) =>
    and(x.id.eq(correction.id), x.status.in(["pending", "under_review"]))
  ).updateAndCount({ status: "cancelled" });

  if (updated === 0) {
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

  const placementRequestRow = await db.orm.public.PlacementChangeRequest.where(
    (x) =>
      and(
        x.slug.eq(input.slug),
        x.placement.some((placement) => placement.studentId.eq(actorBig))
      )
  )
    .select("id", "requestType", "slug", "status")
    .include("placement", (placement) =>
      placement.include("company", (company) =>
        company.select("registeredName")
      )
    )
    .first();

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

  const correctionRow = await db.orm.public.AccountCorrectionRequest.where(
    (x) =>
      and(
        x.slug.eq(input.slug),
        or(x.requesterId.eq(actorBig), x.targetUserId.eq(actorBig))
      )
  )
    .select("id", "slug", "status")
    .first();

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

  const complaint = await db.orm.public.CompanyComplaint.where({
    complainantId: actorBig,
    slug: input.slug,
  })
    .select("status")
    .first();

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
  readonly birthday: Date | string | null;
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
  readonly previousValues: unknown;
  readonly proposedChanges: unknown;
  readonly reason: string;
  readonly recordVersion: number;
  readonly requesterId: bigint;
  readonly reviewer: CorrectionReviewerRow | null;
  readonly reviewerId: bigint | null;
  readonly slug: string;
  readonly status: string;
  readonly targetUser:
    | (CorrectionUser & {
        readonly name: string;
      })
    | null;
  readonly targetUserId: bigint;
}

const activeReviewActor = async (
  db: DatabaseClient,
  id: bigint,
  role: "admin" | "auditor"
) =>
  await db.orm.public.User.where({
    archivedAt: null,
    id,
    role,
    status: "active",
  })
    .select("id")
    .first();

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
  const companies = await db.orm.public.Company.where((x) =>
    and(
      x.assignedManager.some((manager) =>
        and(
          manager.archivedAt.eq(null),
          manager.role.eq("auditor"),
          manager.status.eq("active")
        )
      ),
      or(
        x.employerUserId.eq(targetUserId),
        x.companyRepresentatives.some((representative) =>
          representative.userId.eq(targetUserId)
        )
      )
    )
  )
    .select("assignedManagerId")
    .all();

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

  if (
    row.targetUser === null ||
    !reviewTargetRoles(role).includes(row.targetUser.role)
  ) {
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

const updateCorrectionUser = async (
  db: DatabaseClient,
  user: CorrectionUser,
  values: ReturnType<typeof identityValues>,
  fullName: string,
  proposed: Record<string, string>
) => {
  await db.orm.public.User.where((x) =>
    and(x.id.eq(user.id), x.updatedAt.eq(user.updatedAt))
  ).updateFirst({
    birthday: values.birthday.length > 0 ? values.birthday : null,
    extensionName: values.extensionName || null,
    givenName: values.givenName,
    gender: values.gender || null,
    middleName: values.middleName || null,
    name: fullName,
    surname: values.surname,
  });

  const proposedEmail = proposed["email"];

  if (proposedEmail !== undefined) {
    await db.orm.public.User.where({ id: user.id }).updateFirst({
      email: proposedEmail,
      emailVerified: true,
    });
  }

  const { studentId } = proposed;

  if (studentId !== undefined) {
    await db.orm.public.StudentProfile.where({ userId: user.id }).updateFirst({
      studentId,
    });
  }

  return proposedEmail;
};

const updateCorrectedRepresentative = async (
  db: DatabaseClient,
  userId: bigint,
  fullName: string,
  proposedEmail: string | undefined,
  nameChanged: boolean
) => {
  if (proposedEmail === undefined && !nameChanged) {
    return;
  }

  const data = { fullName };

  if (proposedEmail !== undefined) {
    Object.assign(data, { email: proposedEmail });
  }

  await db.orm.public.CompanyRepresentative.where({ userId }).updateAndCount(
    data
  );
};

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

  const proposedEmail = await updateCorrectionUser(
    db,
    user,
    values,
    fullName,
    proposed
  );

  if (proposed["employeeId"] !== undefined) {
    const employeeId = proposed["employeeId"].trim();

    await db.orm.public.StaffProfile.upsert({
      create: {
        employeeId: employeeId.length > 0 ? employeeId : null,
        slug: `staff-${randomUUID()}`,
        userId: user.id,
      },
      update: { employeeId: employeeId.length > 0 ? employeeId : null },
      conflictOn: ["userId"],
    });
  }

  const nameChanged = [
    "givenName",
    "middleName",
    "surname",
    "extensionName",
  ].some((field) => proposed[field] !== undefined);

  if (user.role === "company_representative") {
    await updateCorrectedRepresentative(
      db,
      user.id,
      fullName,
      proposedEmail,
      nameChanged
    );
  }

  if (proposedEmail !== undefined) {
    await db.orm.public.Session.where({ userId: user.id }).deleteAndCount();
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

  const row = await db.orm.public.AccountCorrectionRequest.where((x) =>
    and(
      x.slug.eq(input.slug),
      x.requesterId.neq(id),
      x.targetUserId.neq(id),
      x.status.in(["pending", "under_review"]),
      x.targetUser.some((target) =>
        target.role.in(reviewTargetRoles(input.role))
      )
    )
  )
    .include("reviewer", (reviewer) =>
      reviewer.select("archivedAt", "id", "role", "status")
    )
    .include("targetUser", (target) =>
      target.include("staffProfile").include("studentProfile")
    )
    .first();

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

  const claimed = await db.orm.public.AccountCorrectionRequest.where((x) =>
    and(
      x.id.eq(row.id),
      x.recordVersion.eq(row.recordVersion),
      x.status.in(["pending", "under_review"])
    )
  ).updateAndCount((request, { fns }) => ({
    recordVersion: fns.raw`${request.recordVersion} + 1`.returns("pg/int4@1"),
    reviewerId: id,
  }));

  if (claimed === 0) {
    return null;
  }

  const issued = createCorrectionEmailVerification({
    email,
    now: input.now,
    requestId: String(row.id),
  });

  await db.orm.public.Verification.where((x) =>
    and(
      x.identifier.like(`${correctionEmailIdentifierPrefix}%`),
      x.value.eq(String(row.id))
    )
  ).deleteAndCount();

  await db.orm.public.Verification.create(issued.record);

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

  const updated = await db.orm.public.AccountCorrectionRequest.where((x) =>
    and(
      x.id.eq(row.id),
      x.recordVersion.eq(row.recordVersion),
      x.status.in(["pending", "under_review"])
    )
  ).updateAndCount((request, { fns }) => {
    const base = {
      recordVersion: fns.raw`${request.recordVersion} + 1`.returns("pg/int4@1"),
      reviewReason: input.reason,
      reviewedAt: input.now,
      reviewerId: id,
      status: input.decision,
    };

    return approve ? { ...base, appliedValues: proposed } : base;
  });

  if (updated === 0) {
    return false;
  }

  if (approve) {
    await applyCorrection(db, user, proposed);
  }

  if (input.decision !== "under_review") {
    await db.orm.public.Verification.where((x) =>
      and(
        x.identifier.like(`${correctionEmailIdentifierPrefix}%`),
        x.value.eq(String(row.id))
      )
    ).deleteAndCount();
  }

  await db.orm.public.Notification.create({
    body: input.reason,
    notificationType: "correction_request",
    recipientId: user.id,
    slug: randomUUID(),
    subjectId: row.id,
    subjectSlug: row.slug,
    subjectType: "account_correction",
    title: correctionDecisionTitle(input.decision),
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

  if (user === null) {
    return reviewUnavailable();
  }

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

const verifyStudentEmailChangeEmail = async (
  db: DatabaseClient,
  value: string
) => {
  const direct = parseStudentEmailChangeVerification(value);

  if (direct === null) {
    return null;
  }

  const userId = toBigIntId(direct.userId);

  if (userId === null) {
    return Result.succeed(audited(false, []));
  }

  const user = await db.orm.public.User.where({
    archivedAt: null,
    id: userId,
    role: "student",
  })
    .select("email", "id", "slug")
    .first();

  if (user === null || user.email.trim().toLowerCase() !== direct.email) {
    return Result.succeed(audited(false, []));
  }

  const updatedUser = await db.orm.public.User.where({
    email: user.email,
    emailVerified: false,
    id: user.id,
  }).updateAndCount({ emailVerified: true });

  if (updatedUser === 0) {
    return Result.succeed(audited(false, []));
  }

  await db.orm.public.Verification.where((x) =>
    x.value.like(`${studentEmailChangeVerificationPrefix}${String(user.id)}:%`)
  ).deleteAndCount();

  return Result.succeed(
    audited(true, [
      {
        actorId: String(user.id),
        actorRole: "student",
        action: "student.email_verified",
        metadata: { fields: ["email"] },
        outcome: "done",
        targetId: user.slug,
        targetType: "user",
      },
    ])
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

  const match = await db.orm.public.Verification.where((x) =>
    and(x.expiresAt.gt(input.now), x.identifier.eq(identifier))
  )
    .select("id", "value")
    .first();

  if (match === null) {
    return Result.succeed(audited(false, []));
  }

  const directResult = await verifyStudentEmailChangeEmail(db, match.value);

  if (directResult !== null) {
    return directResult;
  }

  const requestId = toBigIntId(match.value);

  if (requestId === null) {
    return Result.succeed(audited(false, []));
  }

  const row = await db.orm.public.AccountCorrectionRequest.where({
    id: requestId,
  })
    .include("targetUser")
    .first();

  if (
    row === null ||
    row.targetUser === null ||
    (row.status !== "pending" && row.status !== "under_review") ||
    row.newEmailVerifiedAt !== null
  ) {
    return Result.succeed(audited(false, []));
  }

  const { targetUser } = row;
  const proposed = stringRecordOf(storedJsonOf(row.proposedChanges)) ?? {};
  const previous = stringRecordOf(storedJsonOf(row.previousValues)) ?? {};
  const email = proposed["email"]?.trim() ?? "";

  if (
    email.length === 0 ||
    targetUser.email === email ||
    (previous["email"] !== undefined && targetUser.email !== previous["email"])
  ) {
    return Result.succeed(audited(false, []));
  }

  const updated = await db.orm.public.AccountCorrectionRequest.where((x) =>
    and(
      x.id.eq(row.id),
      x.newEmailVerifiedAt.eq(null),
      x.status.in(["pending", "under_review"])
    )
  ).updateAndCount((request, { fns }) => ({
    newEmailVerifiedAt: input.now,
    recordVersion: fns.raw`${request.recordVersion} + 1`.returns("pg/int4@1"),
  }));

  if (updated === 0) {
    return Result.succeed(audited(false, []));
  }

  await db.orm.public.Verification.where((x) =>
    and(
      x.identifier.like(`${correctionEmailIdentifierPrefix}%`),
      x.value.eq(String(row.id))
    )
  ).deleteAndCount();

  return Result.succeed(
    audited(true, [
      {
        actorId: String(row.targetUserId),
        actorRole: targetUser.role,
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

        const rows = await db.orm.public.AccountCorrectionRequest.where((x) =>
          and(
            x.requesterId.neq(id),
            x.targetUserId.neq(id),
            x.status.in(["pending", "under_review"]),
            x.targetUser.some((target) =>
              target.role.in(reviewTargetRoles(input.role))
            )
          )
        )
          .include("reviewer", (reviewer) =>
            reviewer.select("archivedAt", "id", "role", "status")
          )
          .include("targetUser", (target) =>
            target.include("staffProfile").include("studentProfile")
          )
          .orderBy([(x) => x.createdAt.asc(), (x) => x.id.asc()])
          .all();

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
                name: row.targetUser?.name ?? "",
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
            await db.orm.public.Placement.where((x) =>
              and(
                x.studentId.eq(actorBig),
                x.status.in([...ongoingPlacementStatuses])
              )
            )
              .select("id", "status")
              .orderBy([(x) => x.confirmedAt.desc()])
              .first(),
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
