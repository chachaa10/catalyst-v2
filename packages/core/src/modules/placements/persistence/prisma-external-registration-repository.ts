import { randomUUID } from "node:crypto";

import type { Database, DatabaseClient } from "@catalyst-v2/db";
import { and, or } from "@catalyst-v2/db";
import type { AuditMetadata } from "@core/modules/audit/audit.public";
import { studentNoticeTemplates } from "@core/modules/notifications/notifications.public";
import {
  placementConflictError,
  placementNotFoundError,
  placementValidationError,
} from "@core/modules/placements/application/placement-errors";
import type {
  PlacementError,
  PlacementDatabaseReason,
  PlacementValidationReason,
} from "@core/modules/placements/application/placement-errors";
import type { PlacementRecordedEvents } from "@core/modules/placements/application/placement-writes";
import {
  createPlacementRecordedEvents,
  toPlacementWriteOutcome,
} from "@core/modules/placements/application/placement-writes";
import type {
  ConfirmSummaryRecord,
  CreateDraftRepositoryInput,
  DetailRecord,
  HistoryRecord,
  OngoingPlacementRecord,
  OngoingRequestRecord,
  ProofFileRecord,
  ProofVersionRecord,
  RequestListRecord,
  SaveCompanyRepositoryInput,
  SaveDocumentsRepositoryInput,
  SaveInternshipRepositoryInput,
  SaveSupervisorRepositoryInput,
  SubmitRepositoryInput,
  VerifiedCompanyRecord,
  WithdrawRepositoryInput,
} from "@core/modules/placements/application/ports/external-registration-repository";
import type {
  ExternalRequestMetadata,
  NewCompanyInput,
} from "@core/modules/placements/domain/external-registration";
import {
  combineAddress,
  competingApplicationStatuses,
  decodeStudentNotes,
  editableRequestStatuses,
  encodeStudentNotes,
  evidenceTypeLabels,
  evidenceTypes,
  feedbackEntriesFor,
  isOneOf,
  ongoingPlacementStatuses,
  ongoingRequestStatuses,
  withdrawableRequestStatuses,
} from "@core/modules/placements/domain/external-registration";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { decodeRowResult } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import { Effect, Predicate, Result, Schema } from "effect";

import { asPlacementError } from "./persistence-errors";
import {
  adviserScopedAssignmentSchema,
  adviserScopeAssignmentSchema,
  cleanupCompanyRowSchema,
  competingApplicationRowSchema,
  convertedRequestRowSchema,
  enrollmentHoursRowSchema,
  externalAdviserRowSchema,
  externalEnrollmentRowSchema,
  externalHistoryAuditRowSchema,
  externalOtherRequestRowSchema,
  externalPlacementRequestProofRowSchema,
  externalProofFileWithIdSchema,
  externalRequestBasicRowSchema,
  externalRequestDetailRowSchema,
  externalRequestListRowSchema,
  ongoingExternalRequestRowSchema,
  ongoingPlacementRowSchema,
  pendingOfferRowSchema,
  proofDownloadFileRowSchema,
  proofFileRowSchema,
  proofHistoryAuditRowSchema,
  proofVersionFileRowSchema,
  simpleRoleStatusRowSchema,
  slugRowSchema,
  userInstitutionRowSchema,
  verifiedCompanyRowSchema,
} from "./placements-row-schemas";

type TransactionClient = DatabaseClient;

const runOnClient = async <A>(
  client: DatabaseClient,
  run: (tx: DatabaseClient) => Promise<A>
) => await run(client);

const conflictError = placementConflictError;
const notFoundError = placementNotFoundError;
const validationError = placementValidationError;

const asAppError = (cause: unknown, reason: PlacementDatabaseReason) => {
  let current = cause;

  while (Predicate.isObject(current)) {
    if ("sqlState" in current && Predicate.isString(current["sqlState"])) {
      return current["sqlState"] === "23505"
        ? conflictError("external_concurrent_confirmation")
        : asPlacementError(cause, reason);
    }

    if (!("cause" in current)) {
      break;
    }

    current = current["cause"];
  }

  return asPlacementError(cause, reason);
};

const dbResultCall = <A>(
  reason: PlacementDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError | PlacementError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asAppError(cause, reason),
      try: run,
    });

    return yield* Result.match(result, {
      onFailure: (cause) => Effect.fail(asAppError(cause, reason)),
      onSuccess: Effect.succeed,
    });
  });

const dateOrIsoSchema = Schema.Union([Schema.Date, Schema.DateFromString]);

const requestDateFields = {
  expectedEndDate: Schema.NullOr(dateOrIsoSchema),
  expectedStartDate: Schema.NullOr(dateOrIsoSchema),
};

const requestBasicRowSchemaCurrent = Schema.Struct({
  ...externalRequestBasicRowSchema.fields,
  ...requestDateFields,
});

const requestDetailRowSchemaCurrent = Schema.Struct({
  ...externalRequestDetailRowSchema.fields,
  ...requestDateFields,
});

type RequestDetailRow = Schema.Schema.Type<
  typeof requestDetailRowSchemaCurrent
>;

type RequestBasicRow = Schema.Schema.Type<typeof requestBasicRowSchemaCurrent>;

const requireBigInt = (value: string, reason: PlacementValidationReason) => {
  const parsed = toBigIntId(value);

  if (parsed === null) {
    throw validationError(reason);
  }

  return parsed;
};

const iso = (value: Date | string | null | undefined) => {
  if (value === null || value === undefined) {
    return null;
  }

  return Predicate.isString(value) ? value : value.toISOString();
};

const dateInput = (value: Date | string | null | undefined) => {
  if (value === null || value === undefined) {
    return "";
  }

  return Predicate.isString(value)
    ? value.slice(0, 10)
    : value.toISOString().slice(0, 10);
};

const dateValue = (value: string | null | undefined) => {
  if (value === null || value === undefined || value.trim().length === 0) {
    return null;
  }

  return value.trim();
};

const allowedProofMimeTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

const historyMetadataOf = (value: Schema.JsonObject | null) => {
  if (value === null) {
    return null;
  }

  const result: Record<string, string | number | boolean | string[] | null> =
    {};

  for (const [key, item] of Object.entries(value)) {
    if (key === "outcome") {
      continue;
    }

    if (
      item === null ||
      Predicate.isString(item) ||
      Predicate.isNumber(item) ||
      Predicate.isBoolean(item)
    ) {
      result[key] = item;
    } else if (Array.isArray(item)) {
      const strings = item.filter((entry): entry is string =>
        Predicate.isString(entry)
      );

      if (strings.length === item.length) {
        result[key] = strings;
      }
    }
  }

  return Object.keys(result).length === 0 ? null : result;
};

const evidenceTypeLabelFor = (value: string) => {
  const type = evidenceTypes.find((candidate) => candidate === value);

  return type === undefined
    ? evidenceTypeLabels.other
    : evidenceTypeLabels[type];
};

const metaString = (
  value: string | number | boolean | string[] | null | undefined
) => (Predicate.isString(value) ? value : null);

const activeCompanyWhere = {
  archivedAt: null,
  mergedIntoId: null,
  status: "verified" as const,
  suspendedAt: null,
};

const mapVerifiedCompany = (rowInput: {
  address: string;
  contactEmail: string;
  contactPhone: string;
  description: string | null;
  industry: string;
  registeredName: string;
  slug: string;
  website: string | null;
}) =>
  Result.map(
    decodeRowResult(verifiedCompanyRowSchema, rowInput),
    (row) =>
      ({
        address: row.address,
        companyId: row.slug,
        contactEmail: row.contactEmail,
        contactPhone: row.contactPhone,
        description: row.description,
        industry: row.industry,
        registeredName: row.registeredName,
        website: row.website,
      }) satisfies VerifiedCompanyRecord
  );

const insetAddressParts = (
  address: string,
  metadata: ExternalRequestMetadata
) => {
  if (
    metadata.companyAddressLine.length > 0 ||
    metadata.companyCity.length > 0
  ) {
    return {
      addressLine: metadata.companyAddressLine,
      city: metadata.companyCity,
    };
  }

  const comma = address.lastIndexOf(",");

  if (comma === -1) {
    return { addressLine: address, city: "" };
  }

  return {
    addressLine: address.slice(0, comma).trim(),
    city: address.slice(comma + 1).trim(),
  };
};

const mapDetail = (
  rowInput: RequestDetailRow,
  history: readonly HistoryRecord[],
  competingApplications: DetailRecord["competingApplications"],
  pendingOffers: DetailRecord["pendingOffers"],
  otherRequests: DetailRecord["otherRequests"],
  requiredHoursSnapshot: number | null = null,
  proofVersions: readonly ProofVersionRecord[] = []
) =>
  Result.map(
    decodeRowResult(externalRequestDetailRowSchema, rowInput),
    (row) => {
      const decoded = decodeStudentNotes(row.studentNotes);
      const rep = row.company.companyRepresentatives[0] ?? null;

      const addressParts = insetAddressParts(
        row.company.address,
        decoded.metadata
      );

      const { companyMode } = decoded.metadata;
      const { supervisorPosition } = decoded.metadata;

      return {
        address: row.company.address,
        addressLine: addressParts.addressLine,
        adviserReviewReason: row.adviserReviewReason,
        allowance: decoded.metadata.allowance,
        companyCity: addressParts.city,
        companyContactEmail: row.company.contactEmail,
        companyContactPhone: row.company.contactPhone,
        companyDescription: row.company.description,
        companyIndustry: row.company.industry,
        companyMode,
        companyName: row.company.registeredName,
        companyReviewStatus: row.companyReviewStatus,
        companySlug: row.company.slug,
        companySource: row.company.source,
        companyStatus: row.company.status,
        companyWebsite: row.company.website,
        competingApplications,
        createdAt: row.createdAt.toISOString(),
        decidedAt: iso(row.decidedAt),
        evidenceType: decoded.metadata.evidenceType,
        evidenceTypeLabel: evidenceTypeLabels[decoded.metadata.evidenceType],
        evidenceVersion: decoded.metadata.evidenceVersion,
        expectedEndDate: dateInput(row.expectedEndDate),
        expectedStartDate: dateInput(row.expectedStartDate),
        feedback: feedbackEntriesFor({
          adviserReason: row.adviserReviewReason,
          managerReason: row.managerReviewReason,
        }),
        history,
        institutionId: null,
        managerReviewReason: row.managerReviewReason,
        metadata: decoded.metadata,
        notes: decoded.notes,
        otherRequests,
        pendingOffers,
        placement:
          row.placement === null
            ? null
            : {
                adviserName: row.placement.adviser?.name ?? null,
                confirmedAt: row.placement.confirmedAt.toISOString(),
                requiredHoursSnapshot: row.placement.requiredHoursSnapshot,
                slug: row.placement.slug,
                status: row.placement.status,
              },
        positionTitle: row.positionTitle,
        requiredHoursSnapshot,
        proofFile:
          row.proofOfAcceptanceFile === null
            ? null
            : {
                fileName: row.proofOfAcceptanceFile.originalFilename,
                mimeType: row.proofOfAcceptanceFile.mimeType,
                scanStatus: row.proofOfAcceptanceFile.scanStatus,
                sizeBytes: Number(row.proofOfAcceptanceFile.sizeBytes),
                slug: row.proofOfAcceptanceFile.slug,
                storageKey: row.proofOfAcceptanceFile.storageKey,
                uploadedById: String(row.proofOfAcceptanceFile.uploadedById),
              },
        proofFileId:
          row.proofOfAcceptanceFileId === null
            ? null
            : (row.proofOfAcceptanceFile?.slug ?? null),
        proofVersions,
        representative:
          rep === null || companyMode !== "new"
            ? null
            : {
                email: rep.email,
                fullName: rep.fullName,
                phoneNumber: rep.phoneNumber,
                position: rep.jobTitle,
              },
        responsibilities: row.responsibilities ?? "",
        schedule: row.schedule ?? "",
        slug: row.slug,
        status: row.status,
        submittedAt: iso(row.submittedAt),
        supervisorAdditionalContact:
          decoded.metadata.supervisorAdditionalContact,
        supervisorContact: row.supervisorContact ?? "",
        supervisorDepartment: decoded.metadata.supervisorDepartment,
        supervisorEmail: decoded.metadata.supervisorEmail,
        supervisorName: row.supervisorName ?? "",
        supervisorPhone: decoded.metadata.supervisorPhone,
        supervisorPosition,
        updatedAt: row.updatedAt.toISOString(),
        workArrangement: row.workArrangement,
        workLocation: row.workLocation ?? "",
      };
    }
  );

const requestQuery = (client: DatabaseClient) =>
  client.orm.public.ExternalPlacementRequest.select(
    "adviserReviewReason",
    "companyId",
    "companyReviewStatus",
    "createdAt",
    "decidedAt",
    "enrollmentId",
    "expectedEndDate",
    "expectedStartDate",
    "id",
    "managerReviewReason",
    "positionTitle",
    "proofOfAcceptanceFileId",
    "responsibilities",
    "reviewedByAdviserId",
    "reviewedByManagerId",
    "schedule",
    "slug",
    "status",
    "studentNotes",
    "submittedAt",
    "supervisorContact",
    "supervisorName",
    "updatedAt",
    "workArrangement",
    "workLocation"
  )
    .include("company", (company) =>
      company
        .select(
          "address",
          "archivedAt",
          "contactEmail",
          "contactPhone",
          "description",
          "id",
          "industry",
          "mergedIntoId",
          "registeredName",
          "slug",
          "source",
          "status",
          "submittedById",
          "suspendedAt",
          "website"
        )
        .include("companyRepresentatives", (rep) =>
          rep
            .select("email", "fullName", "jobTitle", "phoneNumber", "status")
            .orderBy((r) => r.createdAt.desc())
            .limit(1)
            .where((r) =>
              and(r.isAuthorizedRepresentative.eq(true), r.status.eq("active"))
            )
        )
    )
    .include("placement", (placement) =>
      placement
        .select("confirmedAt", "requiredHoursSnapshot", "slug", "status")
        .include("adviser", (adviser) => adviser.select("name"))
    )
    .include("proofOfAcceptanceFile", (file) =>
      file.select(
        "id",
        "mimeType",
        "originalFilename",
        "scanStatus",
        "sizeBytes",
        "slug",
        "storageKey",
        "uploadedById"
      )
    );

const loadOwnedRequestBasicRow: (
  client: TransactionClient,
  studentId: bigint,
  slug: string
) => Promise<Result.Result<RequestBasicRow | null, RowDecodeError>> = async (
  client: TransactionClient,
  studentId: bigint,
  slug: string
) => {
  const row = await requestQuery(client).where({ slug, studentId }).first();

  return row === null
    ? Result.succeed(null)
    : decodeRowResult(requestBasicRowSchemaCurrent, row);
};

const requireEditableRequest = async (
  client: TransactionClient,
  studentId: bigint,
  slug: string
) => {
  const requestResult = await loadOwnedRequestBasicRow(client, studentId, slug);

  if (Result.isFailure(requestResult)) {
    return Result.fail(requestResult.failure);
  }

  const request = requestResult.success;

  if (request === null) {
    throw notFoundError("registration_request");
  }

  if (!isOneOf(editableRequestStatuses, request.status)) {
    throw conflictError("external_request_locked_change");
  }

  return Result.succeed(request);
};

const verifiedCompanyData = (input: NewCompanyInput) => ({
  address: combineAddress(input.addressLine, input.cityMunicipality),
  contactEmail: input.businessEmail,
  contactPhone: input.businessPhone,
  description:
    input.description.trim().length > 0 ? input.description.trim() : null,
  industry: input.industry,
  registeredName: input.registeredName,
  website: input.website.trim().length > 0 ? input.website.trim() : null,
});

const cleanupDraftCompanyIfOrphan = async (
  tx: TransactionClient,
  input: { companyId: bigint; studentId: bigint }
) => {
  const company = await tx.orm.public.Company.select(
    "address",
    "id",
    "registeredName",
    "slug",
    "source",
    "status",
    "submittedById"
  )
    .where({ id: input.companyId })
    .first();

  if (company === null) {
    return Result.succeed(false);
  }

  const decodedCompanyResult = decodeRowResult(
    cleanupCompanyRowSchema,
    company
  );

  if (Result.isFailure(decodedCompanyResult)) {
    return Result.fail(decodedCompanyResult.failure);
  }

  const decodedCompany = decodedCompanyResult.success;

  if (
    decodedCompany.source !== "student_submitted" ||
    decodedCompany.status !== "draft" ||
    decodedCompany.submittedById !== input.studentId
  ) {
    return Result.succeed(false);
  }

  const companyId = decodedCompany.id;

  const [
    requests,
    placements,
    postings,
    documents,
    reviews,
    claims,
    changes,
    complaints,
  ] = await Promise.all([
    tx.orm.public.ExternalPlacementRequest.where({ companyId }).aggregate(
      (a) => ({ total: a.count() })
    ),
    tx.orm.public.Placement.where({ companyId }).aggregate((a) => ({
      total: a.count(),
    })),
    tx.orm.public.Posting.where({ companyId }).aggregate((a) => ({
      total: a.count(),
    })),
    tx.orm.public.CompanyDocument.where({ companyId }).aggregate((a) => ({
      total: a.count(),
    })),
    tx.orm.public.CompanyVerificationReview.where({ companyId }).aggregate(
      (a) => ({ total: a.count() })
    ),
    tx.orm.public.EmployerClaim.where({ companyId }).aggregate((a) => ({
      total: a.count(),
    })),
    tx.orm.public.CompanyChangeRequest.where({ companyId }).aggregate((a) => ({
      total: a.count(),
    })),
    tx.orm.public.CompanyComplaint.where({ companyId }).aggregate((a) => ({
      total: a.count(),
    })),
  ]).then((rows) => rows.map((row) => row.total ?? 0));

  if (
    (requests ?? 0) +
      (placements ?? 0) +
      (postings ?? 0) +
      (documents ?? 0) +
      (reviews ?? 0) +
      (claims ?? 0) +
      (changes ?? 0) +
      (complaints ?? 0) >
    0
  ) {
    return Result.succeed(false);
  }

  await tx.orm.public.Company.where({ id: companyId }).deleteFirst();

  return Result.succeed(true);
};

const auditDraft = (
  events: PlacementRecordedEvents,
  input: {
    actorId: bigint;
    action: string;
    reason?: string | null;
    requestSlug: string;
    metadata: AuditMetadata;
  }
) => {
  events.audits.push({
    action: input.action,
    actorId: String(input.actorId),
    actorRole: "student",
    metadata: input.metadata,
    outcome: "done",
    reason: input.reason ?? null,
    targetId: input.requestSlug,
    targetType: "external_placement_request",
  });
};

const requireProofFile = async (
  client: TransactionClient,
  input: { fileSlug: string; studentId: bigint }
) => {
  const fileRow = await client.orm.public.File.select(
    "id",
    "mimeType",
    "originalFilename",
    "scanStatus",
    "sizeBytes",
    "slug",
    "storageKey",
    "uploadedById"
  )
    .where({ slug: input.fileSlug })
    .first();

  if (fileRow === null) {
    throw validationError("external_proof_required");
  }

  const fileResult = decodeRowResult(externalProofFileWithIdSchema, fileRow);

  if (Result.isFailure(fileResult)) {
    return Result.fail(fileResult.failure);
  }

  const file = fileResult.success;

  if (file.uploadedById !== input.studentId) {
    throw validationError("external_proof_not_owned");
  }

  if (!allowedProofMimeTypes.has(file.mimeType)) {
    throw validationError("external_proof_mime_invalid");
  }

  if (file.scanStatus === "infected") {
    throw validationError("external_proof_infected_save");
  }

  if (file.sizeBytes > BigInt(10 * 1024 * 1024)) {
    throw validationError("external_proof_too_large");
  }

  return Result.succeed(file);
};

const adviserScopeScore = (assignment: {
  readonly programId: bigint | null;
  readonly sectionId: bigint | null;
  readonly yearLevel: number | null;
}) =>
  (assignment.sectionId === null ? 0 : 4) +
  (assignment.programId === null ? 0 : 2) +
  (assignment.yearLevel === null ? 0 : 1);

interface AdviserScope {
  programId: bigint;
  sectionId: bigint | null;
  termId: bigint;
  yearLevel: number;
}

const adviserMatchesScope = (
  assignment: {
    readonly programId: bigint | null;
    readonly sectionId: bigint | null;
    readonly termId: bigint;
    readonly yearLevel: number | null;
  },
  scope: AdviserScope
) =>
  assignment.termId === scope.termId &&
  assignment.programId === scope.programId &&
  (assignment.sectionId === null ||
    (scope.sectionId !== null && assignment.sectionId === scope.sectionId)) &&
  (assignment.yearLevel === null || assignment.yearLevel === scope.yearLevel);

const adviserIdsForScopes = async (
  client: TransactionClient,
  scopes: readonly AdviserScope[]
) => {
  if (scopes.length === 0) {
    return Result.succeed<(bigint | null)[]>([]);
  }

  const termIds = [...new Set(scopes.map((scope) => scope.termId))];
  const programIds = [...new Set(scopes.map((scope) => scope.programId))];

  const assignmentRows = await client.orm.public.AdviserAssignment.select(
    "adviserId",
    "programId",
    "sectionId",
    "termId",
    "yearLevel"
  )
    .orderBy((assignment) => assignment.createdAt.desc())
    .where((assignment) =>
      and(
        assignment.status.eq("active"),
        assignment.termId.in(termIds),
        assignment.programId.in(programIds),
        assignment.adviser.some((adviser) =>
          and(
            adviser.role.eq("adviser"),
            adviser.status.eq("active"),
            adviser.archivedAt.eq(null),
            adviser.banned.eq(false)
          )
        )
      )
    )
    .all();

  const relevantRows = assignmentRows.filter((row) =>
    scopes.some((scope) => adviserMatchesScope(row, scope))
  );

  const decodedResult = Result.all(
    relevantRows.map((row) =>
      decodeRowResult(adviserScopedAssignmentSchema, row)
    )
  );

  return Result.map(decodedResult, (assignments) =>
    scopes.map((scope) => {
      const matching = assignments.filter((assignment) =>
        adviserMatchesScope(assignment, scope)
      );
      const ordered = matching.toSorted(
        (left, right) => adviserScopeScore(right) - adviserScopeScore(left)
      );

      return ordered[0]?.adviserId ?? null;
    })
  );
};

const adviserIdForScope = async (
  client: TransactionClient,
  input: {
    programId: bigint;
    sectionId: bigint | null;
    termId: bigint;
    yearLevel: number;
  }
) => {
  const sectionMatches =
    input.sectionId === null ? [null] : [null, input.sectionId];

  const assignmentRows = await client.orm.public.AdviserAssignment.select(
    "adviserId",
    "programId",
    "sectionId",
    "yearLevel"
  )
    .orderBy((assignment) => assignment.createdAt.desc())
    .where((assignment) =>
      and(
        or(
          ...sectionMatches.map((sectionId) =>
            assignment.sectionId.eq(sectionId)
          )
        ),
        assignment.programId.eq(input.programId),
        or(
          assignment.yearLevel.eq(null),
          assignment.yearLevel.eq(input.yearLevel)
        ),
        assignment.status.eq("active"),
        assignment.adviser.some((adviser) =>
          and(
            adviser.role.eq("adviser"),
            adviser.status.eq("active"),
            adviser.archivedAt.eq(null),
            adviser.banned.eq(false)
          )
        ),
        assignment.termId.eq(input.termId)
      )
    )
    .all();

  return Result.map(
    Result.all(
      assignmentRows.map((row) =>
        decodeRowResult(adviserScopeAssignmentSchema, row)
      )
    ),
    (assignments) => {
      const ordered = assignments.toSorted(
        (left, right) => adviserScopeScore(right) - adviserScopeScore(left)
      );

      return ordered[0]?.adviserId ?? null;
    }
  );
};

const proofDownloadRecordOf = (fileInput: {
  mimeType: string;
  originalFilename: string;
  scanStatus: string;
  sizeBytes: bigint;
  slug: string;
  storageKey: string;
  uploadedById: bigint;
}) =>
  Result.map(
    decodeRowResult(proofDownloadFileRowSchema, fileInput),
    (file) => ({
      fileName: file.originalFilename,
      mimeType: file.mimeType,
      scanStatus: file.scanStatus,
      sizeBytes: Number(file.sizeBytes),
      slug: file.slug,
      storageKey: file.storageKey,
      uploadedById: String(file.uploadedById),
    })
  );

const unrecordedProofSlug = (
  slug: string | null,
  currentProofSlug: string | null,
  versionEntries: ReadonlyMap<string, unknown>
): slug is string =>
  slug !== null &&
  slug !== "none" &&
  slug !== currentProofSlug &&
  !versionEntries.has(slug);

const versionEntriesFromHistory = (
  history: readonly HistoryRecord[],
  currentProofSlug: string | null
) => {
  const versionEntries = new Map<
    string,
    { evidenceType: string; versionLabel: string }
  >();

  for (const entry of history) {
    if (entry.action !== "external.proof.replace" || entry.metadata === null) {
      continue;
    }

    const previousSlug = metaString(entry.metadata["previousFileSlug"]);
    const newSlug = metaString(entry.metadata["newFileSlug"]);

    const previousVersion = metaString(
      entry.metadata["previousEvidenceVersion"]
    );

    const previousType = metaString(entry.metadata["previousEvidenceType"]);
    const newVersion = metaString(entry.metadata["evidenceVersion"]);
    const newType = metaString(entry.metadata["evidenceType"]);

    if (unrecordedProofSlug(previousSlug, currentProofSlug, versionEntries)) {
      versionEntries.set(previousSlug, {
        evidenceType: previousType ?? "other",
        versionLabel:
          previousVersion !== null && previousVersion !== "none"
            ? previousVersion
            : "Earlier version",
      });
    }

    if (unrecordedProofSlug(newSlug, currentProofSlug, versionEntries)) {
      versionEntries.set(newSlug, {
        evidenceType: newType ?? "other",
        versionLabel: newVersion ?? "Earlier version",
      });
    }
  }

  return versionEntries;
};

const proofVersionsFor = async (
  db: Database,
  studentId: bigint,
  versionEntries: ReadonlyMap<
    string,
    { evidenceType: string; versionLabel: string }
  >
) => {
  const versionSlugs = [...versionEntries.keys()];

  if (versionSlugs.length === 0) {
    return Result.succeed<ProofVersionRecord[]>([]);
  }

  const versionFiles = await db.orm.public.File.select(
    "mimeType",
    "originalFilename",
    "scanStatus",
    "sizeBytes",
    "slug"
  )
    .where((file) =>
      and(
        file.mimeType.in([...allowedProofMimeTypes]),
        file.slug.in(versionSlugs),
        file.uploadedById.eq(studentId)
      )
    )
    .all();

  const versionFilesResult = Result.all(
    versionFiles.map((file) => decodeRowResult(proofVersionFileRowSchema, file))
  );

  if (Result.isFailure(versionFilesResult)) {
    return Result.fail(versionFilesResult.failure);
  }

  const versionFileBySlug = new Map(
    versionFilesResult.success.map((file) => [file.slug, file])
  );

  return Result.succeed(
    versionSlugs.flatMap((fileSlug) => {
      const file = versionFileBySlug.get(fileSlug);
      const version = versionEntries.get(fileSlug);

      if (file === undefined || version === undefined) {
        return [];
      }

      return [
        {
          evidenceTypeLabel: evidenceTypeLabelFor(version.evidenceType),
          fileName: file.originalFilename,
          fileSlug: file.slug,
          mimeType: file.mimeType,
          scanStatus: file.scanStatus,
          sizeBytes: Number(file.sizeBytes),
          versionLabel: version.versionLabel,
        },
      ];
    }) satisfies ProofVersionRecord[]
  );
};

const requestDetailFor = async (
  db: Database,
  studentId: string,
  requestSlug: string
) => {
  const id = requireBigInt(studentId, "student_record_missing");

  const rowInput = await requestQuery(db)
    .where({ slug: requestSlug, studentId: id })
    .first();

  if (rowInput === null) {
    return Result.succeed(null);
  }

  const decodedRowResult = decodeRowResult(
    requestDetailRowSchemaCurrent,
    rowInput
  );

  if (Result.isFailure(decodedRowResult)) {
    return Result.fail(decodedRowResult.failure);
  }

  const row = decodedRowResult.success;

  const [
    historyRows,
    applicationRows,
    offerRows,
    otherRequestRows,
    activeEnrollment,
    userRow,
  ] = await Promise.all([
    db.orm.public.AuditLog.select("action", "createdAt", "newValues", "reason")
      .orderBy((entry) => entry.createdAt.desc())
      .where({
        entitySlug: requestSlug,
        entityType: "external_placement_request",
      })
      .all(),
    db.orm.public.Application.select("slug", "status")
      .orderBy((application) => application.appliedAt.desc())
      .include("interviewRounds", (round) =>
        round
          .select("startsAt")
          .where((r) => and(r.cancelledAt.eq(null), r.startsAt.gt(new Date())))
          .orderBy((r) => r.startsAt.asc())
      )
      .include("posting", (posting) =>
        posting
          .select("positionTitle")
          .include("company", (company) => company.select("registeredName"))
      )
      .where((application) =>
        and(
          application.status.in([...competingApplicationStatuses]),
          application.studentId.eq(id)
        )
      )
      .all(),
    db.orm.public.Offer.select("slug", "status")
      .orderBy((offer) => offer.createdAt.desc())
      .include("application", (application) => application.select("slug"))
      .where((offer) =>
        and(
          offer.application.some((application) => application.studentId.eq(id)),
          offer.status.eq("pending")
        )
      )
      .all(),
    db.orm.public.ExternalPlacementRequest.select("slug", "status")
      .orderBy((request) => request.updatedAt.desc())
      .include("company", (company) => company.select("registeredName"))
      .where((request) =>
        and(
          request.id.neq(row.id),
          request.status.in([...ongoingRequestStatuses]),
          request.studentId.eq(id)
        )
      )
      .all(),
    db.orm.public.Enrollment.include("program", (program) =>
      program.select("requiredHoursDefault")
    )
      .orderBy((enrollment) => enrollment.enrolledAt.desc())
      .where((enrollment) =>
        and(
          enrollment.status.eq("enrolled"),
          enrollment.studentId.eq(id),
          enrollment.term.some((term) => term.status.eq("active"))
        )
      )
      .first(),
    db.orm.public.User.select("institutionId").where({ id }).first(),
  ]);

  const historyResult = Result.all(
    historyRows.map((entryInput, index) =>
      Result.map(
        decodeRowResult(externalHistoryAuditRowSchema, entryInput),
        (entry) => ({
          action: entry.action,
          createdAt: entry.createdAt.toISOString(),
          key: `${entry.action}:${entry.createdAt.toISOString()}:${index}`,
          metadata: historyMetadataOf(entry.newValues),
          reason: entry.reason,
        })
      )
    )
  );

  if (Result.isFailure(historyResult)) {
    return Result.fail(historyResult.failure);
  }

  const history = historyResult.success;
  const currentProofSlug = row.proofOfAcceptanceFile?.slug ?? null;
  const versionEntries = versionEntriesFromHistory(history, currentProofSlug);
  const proofVersionsResult = await proofVersionsFor(db, id, versionEntries);

  if (Result.isFailure(proofVersionsResult)) {
    return Result.fail(proofVersionsResult.failure);
  }

  const competingApplicationsResult = Result.all(
    applicationRows.map((application) =>
      Result.map(
        decodeRowResult(competingApplicationRowSchema, application),
        (decoded) => ({
          interviews: application.interviewRounds.map((round) =>
            round.startsAt.toISOString()
          ),
          companyName: decoded.posting.company.registeredName,
          positionTitle: decoded.posting.positionTitle,
          slug: decoded.slug,
          status: decoded.status,
        })
      )
    )
  );

  const pendingOffersResult = Result.all(
    offerRows.map((offer) =>
      Result.map(decodeRowResult(pendingOfferRowSchema, offer), (decoded) => ({
        applicationSlug: decoded.application.slug,
        slug: decoded.slug,
        status: decoded.status,
      }))
    )
  );

  const otherRequestsResult = Result.all(
    otherRequestRows.map((otherInput) =>
      Result.map(
        decodeRowResult(externalOtherRequestRowSchema, otherInput),
        (other) => ({
          companyName: other.company.registeredName,
          slug: other.slug,
          status: other.status,
        })
      )
    )
  );

  const requiredHoursResult =
    activeEnrollment === null
      ? Result.succeed<number | null>(null)
      : Result.map(
          decodeRowResult(enrollmentHoursRowSchema, activeEnrollment),
          (decoded) => decoded.program.requiredHoursDefault
        );

  const institutionIdResult =
    userRow === null
      ? Result.succeed<bigint | null>(null)
      : Result.map(
          decodeRowResult(userInstitutionRowSchema, userRow),
          (decoded) => decoded.institutionId
        );

  return Result.flatMap(
    Result.all({
      competingApplications: competingApplicationsResult,
      institutionId: institutionIdResult,
      otherRequests: otherRequestsResult,
      pendingOffers: pendingOffersResult,
      requiredHoursSnapshot: requiredHoursResult,
    }),
    ({
      competingApplications,
      institutionId,
      otherRequests,
      pendingOffers,
      requiredHoursSnapshot,
    }) =>
      Result.map(
        mapDetail(
          row,
          history,
          competingApplications,
          pendingOffers,
          otherRequests,
          requiredHoursSnapshot,
          proofVersionsResult.success
        ),
        (detail) => ({
          ...detail,
          institutionId: institutionId === null ? null : String(institutionId),
        })
      )
  );
};

const proofHistoryAllowedSlugs = (
  currentSlug: string | null,
  entries: readonly { newValues: Schema.JsonObject | null }[]
) => {
  const allowedSlugs = new Set<string>();

  if (currentSlug !== null) {
    allowedSlugs.add(currentSlug);
  }

  for (const entry of entries) {
    const metadata = historyMetadataOf(entry.newValues);

    if (metadata === null) {
      continue;
    }

    for (const key of ["newFileSlug", "previousFileSlug"]) {
      const value = metadata[key];

      if (Predicate.isString(value) && value !== "none") {
        allowedSlugs.add(value);
      }
    }
  }

  return allowedSlugs;
};

const proofDownloadFor = async (
  db: Database,
  studentId: string,
  requestSlug: string,
  fileSlug: string | null
) => {
  const id = requireBigInt(studentId, "student_record_missing");

  const rowInput = await db.orm.public.ExternalPlacementRequest.include(
    "proofOfAcceptanceFile",
    (file) =>
      file.select(
        "mimeType",
        "originalFilename",
        "scanStatus",
        "sizeBytes",
        "slug",
        "storageKey",
        "uploadedById"
      )
  )
    .where({ slug: requestSlug, studentId: id })
    .first();

  if (rowInput === null) {
    return Result.succeed<ProofFileRecord | null>(null);
  }

  const rowResult = decodeRowResult(
    externalPlacementRequestProofRowSchema,
    rowInput
  );

  if (Result.isFailure(rowResult)) {
    return Result.fail(rowResult.failure);
  }

  const row = rowResult.success;

  if (fileSlug === null || fileSlug.length === 0) {
    return row.proofOfAcceptanceFile === null
      ? Result.succeed<ProofFileRecord | null>(null)
      : proofDownloadRecordOf(row.proofOfAcceptanceFile);
  }

  const auditRows = await db.orm.public.AuditLog.select("newValues")
    .where({
      action: "external.proof.replace",
      entitySlug: requestSlug,
      entityType: "external_placement_request",
    })
    .all();

  const historyEntriesResult = Result.all(
    auditRows.map((entryInput) =>
      decodeRowResult(proofHistoryAuditRowSchema, entryInput)
    )
  );

  if (Result.isFailure(historyEntriesResult)) {
    return Result.fail(historyEntriesResult.failure);
  }

  const allowedSlugs = proofHistoryAllowedSlugs(
    row.proofOfAcceptanceFile?.slug ?? null,
    historyEntriesResult.success
  );

  if (!allowedSlugs.has(fileSlug)) {
    return Result.succeed<ProofFileRecord | null>(null);
  }

  const fileRow = await db.orm.public.File.select(
    "mimeType",
    "originalFilename",
    "scanStatus",
    "sizeBytes",
    "slug",
    "storageKey",
    "uploadedById"
  )
    .where({ slug: fileSlug })
    .first();

  if (fileRow === null) {
    return Result.succeed<ProofFileRecord | null>(null);
  }

  const fileResult = decodeRowResult(proofDownloadFileRowSchema, fileRow);

  if (Result.isFailure(fileResult)) {
    return Result.fail(fileResult.failure);
  }

  const file = fileResult.success;

  if (file.uploadedById !== id || !allowedProofMimeTypes.has(file.mimeType)) {
    return Result.succeed<ProofFileRecord | null>(null);
  }

  return proofDownloadRecordOf(file);
};

type OwnedRequestBasic = NonNullable<
  Result.Result.Success<Awaited<ReturnType<typeof loadOwnedRequestBasicRow>>>
>;

interface SavedCompanyDetails {
  companyId: bigint;
  companyName: string;
  companyReviewStatus: "not_required" | null;
}

interface SubmitCompanyReview {
  companyReviewStatus: "approved" | "not_required" | "pending";
  nextCompanyStatus: "pending_verification" | null;
  nextManagerReviewReason: string | null;
  nextReviewedByManagerId: bigint | null;
}

interface ConfirmationEnrollment {
  id: bigint;
  program: { requiredHoursDefault: number };
  programId: bigint;
  sectionId: bigint | null;
  termId: bigint;
}

const cohortSnapshotFor = async (
  tx: TransactionClient,
  enrollment: ConfirmationEnrollment
) => {
  const setting = await tx.orm.public.ProgramCohortSettings.where({
    programId: enrollment.programId,
    termId: enrollment.termId,
  }).first();

  return {
    creditCeilingHoursSnapshot: setting?.creditCeilingHours ?? null,
    pefThresholdHoursSnapshot: setting?.pefThresholdHours ?? null,
    requiredHoursSnapshot:
      setting?.requiredHours ?? enrollment.program.requiredHoursDefault,
  };
};

interface ConfirmationAdviser {
  adviser: { name: string } | null;
  adviserId: bigint | null;
}

const createDraftOnClient = async (
  tx: TransactionClient,
  events: PlacementRecordedEvents,
  actorId: bigint,
  input: CreateDraftRepositoryInput
) => {
  const ongoingPlacement = await tx.orm.public.Placement.select("id")
    .where((placement) =>
      and(
        placement.status.in([...ongoingPlacementStatuses]),
        placement.studentId.eq(actorId)
      )
    )
    .first();

  if (ongoingPlacement !== null) {
    throw conflictError("external_ongoing_placement_blocks_registration");
  }

  const ongoingRequest = await tx.orm.public.ExternalPlacementRequest.select(
    "slug"
  )
    .where((request) =>
      and(
        request.status.in([...ongoingRequestStatuses]),
        request.studentId.eq(actorId)
      )
    )
    .first();

  if (ongoingRequest !== null) {
    throw conflictError("external_ongoing_registration_exists");
  }

  const user = await tx.orm.public.User.select(
    "institutionId",
    "role",
    "status"
  )
    .where({ id: actorId })
    .first();

  if (user === null || user.role !== "student" || user.institutionId === null) {
    throw validationError("external_student_school_record_internship");
  }

  const proofFileResult = await requireProofFile(tx, {
    fileSlug: input.proofFileSlug,
    studentId: actorId,
  });

  if (Result.isFailure(proofFileResult)) {
    return Result.fail(proofFileResult.failure);
  }

  const proofFile = proofFileResult.success;

  const enrollment = await tx.orm.public.Enrollment.select("id")
    .orderBy((candidate) => candidate.enrolledAt.desc())
    .where((candidate) =>
      and(
        candidate.status.eq("enrolled"),
        candidate.studentId.eq(actorId),
        candidate.term.some((term) => term.status.eq("active"))
      )
    )
    .first();

  let companyId: bigint;
  let companyStatus: string;
  let companyName: string;

  if (input.companyMode === "verified") {
    const candidate = await tx.orm.public.Company.select("id")
      .where({ slug: input.companySlug ?? "" })
      .first();

    if (candidate !== null) {
      await tx.orm.public.Company.select("id")
        .where({ id: candidate.id })
        .forShare()
        .first();
    }

    const company = await tx.orm.public.Company.select(
      "id",
      "registeredName",
      "status"
    )
      .where({
        ...activeCompanyWhere,
        slug: input.companySlug ?? "",
      })
      .first();

    if (company === null) {
      throw validationError("external_company_verified_required");
    }

    companyId = company.id;
    companyStatus = company.status;
    companyName = company.registeredName;
  } else {
    if (input.company === null) {
      throw validationError("external_company_details_required");
    }

    const created = await tx.orm.public.Company.select(
      "id",
      "registeredName",
      "status"
    ).create({
      ...verifiedCompanyData(input.company),
      institutionId: user.institutionId,
      slug: randomUUID(),
      source: "student_submitted",
      status: "draft",
      submittedById: actorId,
    });

    companyId = created.id;
    companyStatus = created.status;
    companyName = created.registeredName;
  }

  const metadata: ExternalRequestMetadata = {
    ...input.metadata,
    companyFingerprint: input.companyFingerprint,
    companyMode: input.companyMode,
    duplicateConfirmed: input.duplicateConfirmed,
    duplicateMatches: [...input.duplicateMatches],
    evidenceType: input.evidenceType,
    evidenceVersion: input.evidenceVersion,
    supervisorAdditionalContact: input.supervisor.supervisorAdditionalContact,
    supervisorDepartment: input.supervisor.supervisorDepartment,
    supervisorEmail: input.supervisor.supervisorEmail,
    supervisorPhone: input.supervisor.supervisorPhone,
    supervisorPosition: input.supervisor.supervisorPosition,
  };

  const created = await tx.orm.public.ExternalPlacementRequest.select(
    "id",
    "slug"
  ).create({
    companyId,
    companyReviewStatus:
      input.companyMode === "verified" ? "not_required" : null,
    enrollmentId: enrollment?.id ?? null,
    expectedEndDate: dateValue(input.internship.expectedEndDate),
    expectedStartDate: dateValue(input.internship.expectedStartDate),
    positionTitle: input.internship.positionTitle,
    proofOfAcceptanceFileId: proofFile.id,
    responsibilities: input.internship.responsibilities,
    schedule: input.internship.schedule,
    slug: randomUUID(),
    status: "draft",
    studentId: actorId,
    studentNotes: encodeStudentNotes(metadata, input.notes),
    supervisorContact: input.supervisorContact,
    supervisorName: input.supervisor.supervisorName,
    workArrangement: "onsite",
    workLocation: input.internship.workLocation,
  });

  auditDraft(events, {
    action: "external.draft.create",
    actorId,
    metadata: {
      companyMode: input.companyMode,
      companyName,
      companyStatus,
      duplicateChecked: true,
      duplicateConfirmed: input.duplicateConfirmed,
      duplicateMatches: [...input.duplicateMatches],
      evidenceType: input.evidenceType,
      evidenceVersion: input.evidenceVersion,
      proofFileSlug: proofFile.slug,
    },
    requestSlug: created.slug,
  });

  return Result.succeed({ requestSlug: created.slug });
};

const resolveSavedCompany = async (
  tx: TransactionClient,
  actorId: bigint,
  request: OwnedRequestBasic,
  input: SaveCompanyRepositoryInput
) => {
  if (input.companyMode === "verified") {
    const company = await tx.orm.public.Company.select("id", "registeredName")
      .where({
        ...activeCompanyWhere,
        slug: input.companySlug ?? "",
      })
      .first();

    if (company === null) {
      throw validationError("external_company_verified_required");
    }

    return {
      companyId: company.id,
      companyName: company.registeredName,
      companyReviewStatus: "not_required",
    } satisfies SavedCompanyDetails;
  }

  if (input.company === null) {
    throw validationError("external_company_details_required");
  }

  if (input.companyAction === "update" && input.updateCompanySlug !== null) {
    const current = await tx.orm.public.Company.select(
      "id",
      "source",
      "status",
      "submittedById"
    )
      .where({ slug: input.updateCompanySlug })
      .first();

    if (
      current === null ||
      current.id !== request.companyId ||
      current.source !== "student_submitted" ||
      current.status === "verified" ||
      current.submittedById !== actorId
    ) {
      throw conflictError("external_company_edit_locked");
    }

    const updated = await tx.orm.public.Company.select("id", "registeredName")
      .where({ id: current.id })
      .updateFirst(verifiedCompanyData(input.company));

    if (updated === null) {
      throw conflictError("external_company_edit_locked");
    }

    return {
      companyId: updated.id,
      companyName: updated.registeredName,
      companyReviewStatus: null,
    } satisfies SavedCompanyDetails;
  }

  const user = await tx.orm.public.User.select("institutionId")
    .where({ id: actorId })
    .first();

  if (user === null || user.institutionId === null) {
    throw validationError("external_student_school_record_company");
  }

  const created = await tx.orm.public.Company.select(
    "id",
    "registeredName"
  ).create({
    ...verifiedCompanyData(input.company),
    institutionId: user.institutionId,
    slug: randomUUID(),
    source: "student_submitted",
    status: "draft",
    submittedById: actorId,
  });

  return {
    companyId: created.id,
    companyName: created.registeredName,
    companyReviewStatus: null,
  } satisfies SavedCompanyDetails;
};

const saveCompanyOnClient = async (
  tx: TransactionClient,
  events: PlacementRecordedEvents,
  actorId: bigint,
  input: SaveCompanyRepositoryInput
) => {
  const requestResult = await requireEditableRequest(
    tx,
    actorId,
    input.requestSlug
  );

  if (Result.isFailure(requestResult)) {
    return Result.fail(requestResult.failure);
  }

  const request = requestResult.success;

  const oldCompanyId = request.companyId;
  const saved = await resolveSavedCompany(tx, actorId, request, input);

  const metadata: ExternalRequestMetadata = {
    ...input.metadata,
    companyAddressLine:
      input.companyMode === "new" && input.company !== null
        ? input.company.addressLine
        : "",
    companyCity:
      input.companyMode === "new" && input.company !== null
        ? input.company.cityMunicipality
        : "",
    companyFingerprint: input.companyFingerprint,
    companyMode: input.companyMode,
    duplicateConfirmed: input.duplicateConfirmed,
    duplicateMatches: [...input.duplicateMatches],
  };

  await tx.orm.public.ExternalPlacementRequest.select("id")
    .where({ id: request.id })
    .updateFirst({
      companyId: saved.companyId,
      companyReviewStatus: saved.companyReviewStatus,
      studentNotes: encodeStudentNotes(metadata, input.notes),
    });

  const deletedOldResult =
    oldCompanyId === saved.companyId
      ? Result.succeed(false)
      : await cleanupDraftCompanyIfOrphan(tx, {
          companyId: oldCompanyId,
          studentId: actorId,
        });

  if (Result.isFailure(deletedOldResult)) {
    return Result.fail(deletedOldResult.failure);
  }

  const deletedOld = deletedOldResult.success;

  auditDraft(events, {
    action: "external.company.save",
    actorId,
    metadata: {
      companyMode: input.companyMode,
      companyName: saved.companyName,
      companyReviewStatus: saved.companyReviewStatus ?? "none",
      duplicateConfirmed: input.duplicateConfirmed,
      duplicateMatches: [...input.duplicateMatches],
      oldDraftCompanyDeleted: deletedOld,
    },
    requestSlug: request.slug,
  });

  return Result.succeed({ requestSlug: request.slug });
};

const saveDocumentsOnClient = async (
  tx: TransactionClient,
  events: PlacementRecordedEvents,
  actorId: bigint,
  input: SaveDocumentsRepositoryInput
) => {
  const requestResult = await requireEditableRequest(
    tx,
    actorId,
    input.requestSlug
  );

  if (Result.isFailure(requestResult)) {
    return Result.fail(requestResult.failure);
  }

  const request = requestResult.success;

  const previousDecoded = decodeStudentNotes(request.studentNotes);
  const previousEvidenceType = previousDecoded.metadata.evidenceType;

  const previousEvidenceVersion =
    previousDecoded.metadata.evidenceVersion.length > 0
      ? previousDecoded.metadata.evidenceVersion
      : "none";

  const metadata: ExternalRequestMetadata = {
    ...input.metadata,
    evidenceType: input.evidenceType,
    evidenceVersion: input.evidenceVersion,
  };

  let previousFileSlug = request.proofOfAcceptanceFile?.slug ?? null;
  let nextFileId = request.proofOfAcceptanceFileId;

  if (input.proofFileSlug !== null) {
    const proofFileResult = await requireProofFile(tx, {
      fileSlug: input.proofFileSlug,
      studentId: actorId,
    });

    if (Result.isFailure(proofFileResult)) {
      return Result.fail(proofFileResult.failure);
    }

    nextFileId = proofFileResult.success.id;
  }

  await tx.orm.public.ExternalPlacementRequest.select("id")
    .where({ id: request.id })
    .updateFirst({
      proofOfAcceptanceFileId: nextFileId,
      studentNotes: encodeStudentNotes(metadata, input.notes),
    });

  const activeFile =
    input.proofFileSlug === null
      ? request.proofOfAcceptanceFile
      : await tx.orm.public.File.select("slug")
          .where({ slug: input.proofFileSlug })
          .first();

  if (input.proofFileSlug !== null) {
    auditDraft(events, {
      action: "external.proof.replace",
      actorId,
      metadata: {
        evidenceType: input.evidenceType,
        evidenceVersion: input.evidenceVersion,
        newFileSlug: activeFile?.slug ?? input.proofFileSlug,
        previousEvidenceType,
        previousEvidenceVersion,
        previousFileSlug: previousFileSlug ?? "none",
      },
      requestSlug: request.slug,
    });
    previousFileSlug = activeFile?.slug ?? input.proofFileSlug;
  }

  auditDraft(events, {
    action: "external.documents.save",
    actorId,
    metadata: {
      evidenceType: input.evidenceType,
      evidenceVersion: input.evidenceVersion,
      fileSlug: previousFileSlug ?? "none",
    },
    requestSlug: request.slug,
  });

  return Result.succeed({ requestSlug: request.slug });
};

const unchangedApprovedCompany = (
  request: OwnedRequestBasic,
  metadata: ExternalRequestMetadata
) => {
  const { company } = request;

  return (
    company.status === "verified" &&
    request.status === "needs_revision" &&
    metadata.submittedCompanyFingerprint.length > 0 &&
    metadata.submittedCompanyFingerprint === metadata.companyFingerprint &&
    (request.companyReviewStatus === "approved" ||
      request.companyReviewStatus === "not_required")
  );
};

const submitCompanyReview = async (
  tx: TransactionClient,
  request: OwnedRequestBasic,
  metadata: ExternalRequestMetadata
) => {
  if (metadata.companyMode === "verified") {
    const fresh = await tx.orm.public.Company.select("id", "status")
      .where({ ...activeCompanyWhere, id: request.company.id })
      .first();

    if (fresh === null) {
      throw conflictError("external_company_unavailable");
    }

    return {
      companyReviewStatus: "not_required",
      nextCompanyStatus: null,
      nextManagerReviewReason: null,
      nextReviewedByManagerId: null,
    } satisfies SubmitCompanyReview;
  }

  if (unchangedApprovedCompany(request, metadata)) {
    return {
      companyReviewStatus:
        request.companyReviewStatus === "not_required"
          ? "not_required"
          : "approved",
      nextCompanyStatus: null,
      nextManagerReviewReason: request.managerReviewReason,
      nextReviewedByManagerId: request.reviewedByManagerId,
    } satisfies SubmitCompanyReview;
  }

  return {
    companyReviewStatus: "pending",
    nextCompanyStatus: "pending_verification",
    nextManagerReviewReason: null,
    nextReviewedByManagerId: null,
  } satisfies SubmitCompanyReview;
};

const submitRequestOnClient = async (
  tx: TransactionClient,
  events: PlacementRecordedEvents,
  actorId: bigint,
  input: SubmitRepositoryInput
) => {
  const requestResult = await requireEditableRequest(
    tx,
    actorId,
    input.requestSlug
  );

  if (Result.isFailure(requestResult)) {
    return Result.fail(requestResult.failure);
  }

  const request = requestResult.success;

  const proofFileResult = await requireProofFile(tx, {
    fileSlug: request.proofOfAcceptanceFile?.slug ?? "",
    studentId: actorId,
  });

  if (Result.isFailure(proofFileResult)) {
    return Result.fail(proofFileResult.failure);
  }

  const proofFile = proofFileResult.success;

  const ongoingPlacement = await tx.orm.public.Placement.select("id")
    .where((placement) =>
      and(
        placement.status.in([...ongoingPlacementStatuses]),
        placement.studentId.eq(actorId)
      )
    )
    .first();

  if (ongoingPlacement !== null) {
    throw conflictError("external_ongoing_placement_blocks_registration");
  }

  const otherRequest = await tx.orm.public.ExternalPlacementRequest.select(
    "slug"
  )
    .where((other) =>
      and(
        other.id.neq(request.id),
        other.status.in([...ongoingRequestStatuses]),
        other.studentId.eq(actorId)
      )
    )
    .first();

  if (otherRequest !== null) {
    throw conflictError("external_other_registration_in_progress");
  }

  const { company } = request;

  const metadata: ExternalRequestMetadata = {
    ...input.metadata,
    companyMode:
      request.company.source === "student_submitted"
        ? input.metadata.companyMode
        : "verified",
    evidenceType: input.metadata.evidenceType,
    evidenceVersion: input.metadata.evidenceVersion,
  };

  const review = await submitCompanyReview(tx, request, metadata);

  if (review.nextCompanyStatus !== null) {
    await tx.orm.public.Company.select("id")
      .where((updated) =>
        and(
          updated.id.eq(company.id),
          updated.submittedById.eq(actorId),
          updated.employerUserId.eq(null),
          updated.status.in(["draft", "needs_revision"])
        )
      )
      .updateFirst({ status: "pending_verification" });
  }

  const submittedAt = new Date();

  const nextMetadata: ExternalRequestMetadata = {
    ...metadata,
    companyFingerprint: metadata.companyFingerprint,
    submittedCompanyFingerprint:
      metadata.companyMode === "new"
        ? metadata.companyFingerprint
        : metadata.submittedCompanyFingerprint,
  };

  await tx.orm.public.ExternalPlacementRequest.select("id")
    .where({ id: request.id })
    .updateFirst({
      adviserReviewReason: null,
      companyReviewStatus: review.companyReviewStatus,
      decidedAt: null,
      managerReviewReason: review.nextManagerReviewReason,
      reviewedByAdviserId: null,
      reviewedByManagerId: review.nextReviewedByManagerId,
      status: "submitted",
      studentNotes: encodeStudentNotes(nextMetadata, input.notes),
      submittedAt,
    });

  auditDraft(events, {
    action: "external.submit",
    actorId,
    metadata: {
      companyMode: metadata.companyMode,
      companyName: company.registeredName,
      companyReviewStatus: review.companyReviewStatus,
      evidenceType: metadata.evidenceType,
      evidenceVersion: metadata.evidenceVersion,
      newCompanyReviewStatus: review.companyReviewStatus,
      previousAdviserReason: request.adviserReviewReason ?? "none",
      previousCompanyReviewStatus: request.companyReviewStatus ?? "none",
      previousManagerReason: request.managerReviewReason ?? "none",
      previousStatus: request.status,
      proofFileSlug: proofFile.slug,
      resubmission: request.status === "needs_revision",
      submittedAt: submittedAt.toISOString(),
    },
    requestSlug: request.slug,
  });

  return Result.succeed({
    companyName: company.registeredName,
    pendingProposal:
      review.companyReviewStatus === "pending"
        ? { companyId: String(company.id), reference: request.slug }
        : null,
    positionTitle: request.positionTitle,
    requestSlug: request.slug,
    submittedAt: submittedAt.toISOString(),
  });
};

const requireConfirmActor = async (tx: TransactionClient, actorId: bigint) => {
  await tx.orm.public.User.select("id")
    .where({ id: actorId })
    .forUpdate()
    .first();

  const userRow = await tx.orm.public.User.select(
    "archivedAt",
    "banned",
    "role",
    "status"
  )
    .where({ id: actorId })
    .first();

  if (userRow === null) {
    throw conflictError("external_account_inactive_confirmation");
  }

  const userResult = decodeRowResult(simpleRoleStatusRowSchema, userRow);

  if (Result.isFailure(userResult)) {
    return Result.fail(userResult.failure);
  }

  const user = userResult.success;

  if (
    user.role !== "student" ||
    user.status !== "active" ||
    user.banned ||
    user.archivedAt !== null
  ) {
    throw conflictError("external_account_inactive_confirmation");
  }

  return Result.succeed(undefined);
};

const requireConfirmableRequest = async (
  tx: TransactionClient,
  actorId: bigint,
  requestSlug: string,
  review = false
) => {
  const requestResult = await loadOwnedRequestBasicRow(
    tx,
    actorId,
    requestSlug
  );

  if (Result.isFailure(requestResult)) {
    return Result.fail(requestResult.failure);
  }

  const request = requestResult.success;

  if (request === null) {
    throw notFoundError("registration_request");
  }

  if (
    review
      ? request.status !== "submitted" && request.status !== "under_review"
      : request.status !== "approved"
  ) {
    throw conflictError(
      request.status === "confirmed"
        ? "external_request_already_confirmed"
        : "external_request_not_awaiting_confirmation"
    );
  }

  await tx.orm.public.Company.select("id")
    .where({ id: request.companyId })
    .forShare()
    .first();

  const freshCompany = await tx.orm.public.Company.select(
    "archivedAt",
    "mergedIntoId",
    "status",
    "suspendedAt"
  )
    .where({ id: request.companyId })
    .first();

  const companyReviewOk =
    request.companyReviewStatus === "approved" ||
    request.companyReviewStatus === "not_required";

  if (
    !companyReviewOk ||
    freshCompany === null ||
    freshCompany.status !== "verified" ||
    freshCompany.suspendedAt !== null ||
    freshCompany.archivedAt !== null ||
    freshCompany.mergedIntoId !== null
  ) {
    throw conflictError("external_company_verification_invalid");
  }

  if (
    request.proofOfAcceptanceFile === null ||
    request.proofOfAcceptanceFile.uploadedById !== actorId ||
    request.proofOfAcceptanceFile.scanStatus !== "clean"
  ) {
    throw conflictError("external_proof_no_longer_valid");
  }

  return Result.succeed(request);
};

const requireConfirmEnrollment = async (
  tx: TransactionClient,
  actorId: bigint,
  enrollmentId: bigint | null
) => {
  const ongoingPlacement = await tx.orm.public.Placement.select("id")
    .where((placement) =>
      and(
        placement.status.in([...ongoingPlacementStatuses]),
        placement.studentId.eq(actorId)
      )
    )
    .first();

  if (ongoingPlacement !== null) {
    throw conflictError("external_ongoing_placement_exists");
  }

  const enrollment = await tx.orm.public.Enrollment.select(
    "id",
    "programId",
    "sectionId",
    "termId",
    "yearLevel"
  )
    .include("program", (program) =>
      program.select("requiredHoursDefault", "status")
    )
    .orderBy((candidate) => candidate.enrolledAt.desc())
    .where((candidate) =>
      and(
        candidate.id.eq(enrollmentId ?? 0n),
        candidate.status.eq("enrolled"),
        candidate.studentId.eq(actorId),
        candidate.term.some((term) => term.status.eq("active"))
      )
    )
    .first();

  if (enrollment === null || enrollment.id !== enrollmentId) {
    throw conflictError("external_not_enrolled_active_term");
  }

  const decodedResult = decodeRowResult(
    externalEnrollmentRowSchema,
    enrollment
  );

  if (Result.isFailure(decodedResult)) {
    return Result.fail(decodedResult.failure);
  }

  const decodedEnrollment = decodedResult.success;

  if (decodedEnrollment.program.status !== "active") {
    throw conflictError("external_program_inactive_confirmation");
  }

  return Result.succeed({ decodedEnrollment, enrollment });
};

const resolveConfirmationAdviser: (
  tx: TransactionClient,
  enrollment: {
    programId: bigint;
    sectionId: bigint | null;
    termId: bigint;
    yearLevel: number;
  }
) => Promise<Result.Result<ConfirmationAdviser, RowDecodeError>> = async (
  tx: TransactionClient,
  enrollment: {
    programId: bigint;
    sectionId: bigint | null;
    termId: bigint;
    yearLevel: number;
  }
) => {
  const adviserIdResult = await adviserIdForScope(tx, enrollment);

  if (Result.isFailure(adviserIdResult)) {
    return Result.fail(adviserIdResult.failure);
  }

  const adviserId = adviserIdResult.success;

  if (adviserId === null) {
    return Result.succeed<ConfirmationAdviser>({
      adviser: null,
      adviserId: null,
    });
  }

  const adviserRow = await tx.orm.public.User.select("name")
    .where({ id: adviserId })
    .first();

  const adviserResult: Result.Result<{ name: string } | null, RowDecodeError> =
    adviserRow === null
      ? Result.succeed(null)
      : decodeRowResult(externalAdviserRowSchema, adviserRow);

  return adviserResult.pipe(
    Result.map(
      (adviser) =>
        ({
          adviser,
          adviserId,
        }) satisfies ConfirmationAdviser
    )
  );
};

const createConfirmedPlacement = async (
  tx: TransactionClient,
  actorId: bigint,
  request: OwnedRequestBasic,
  decodedEnrollment: ConfirmationEnrollment,
  adviserId: bigint | null,
  confirmedAt: Date
) => {
  const cohortSnapshot = await cohortSnapshotFor(tx, decodedEnrollment);

  const placementRow = await tx.orm.public.Placement.select(
    "slug",
    "requiredHoursSnapshot"
  ).create({
    adviserId,
    companyId: request.company.id,
    confirmedAt,
    creditCeilingHoursSnapshot: cohortSnapshot.creditCeilingHoursSnapshot,
    enrollmentId: decodedEnrollment.id,
    externalRequestId: request.id,
    pefThresholdHoursSnapshot: cohortSnapshot.pefThresholdHoursSnapshot,
    positionTitle: request.positionTitle,
    programId: decodedEnrollment.programId,
    requiredHoursSnapshot: cohortSnapshot.requiredHoursSnapshot,
    schedule: request.schedule,
    sectionId: decodedEnrollment.sectionId,
    slug: randomUUID(),
    source: "external",
    status: "pending_requirements",
    studentId: actorId,
    supervisorContact: request.supervisorContact,
    supervisorName: request.supervisorName,
    workArrangement: request.workArrangement ?? "onsite",
    workLocation: request.workLocation,
  });

  return Result.succeed(placementRow);
};

const withdrawOtherRequests = async (
  tx: TransactionClient,
  events: PlacementRecordedEvents,
  actorId: bigint,
  requestId: bigint,
  requestSlug: string,
  confirmedAt: Date
) => {
  const requestRows = await tx.orm.public.ExternalPlacementRequest.select(
    "id",
    "slug",
    "status"
  )
    .orderBy((request) => request.updatedAt.desc())
    .where((request) =>
      and(
        request.id.neq(requestId),
        request.status.in([...ongoingRequestStatuses]),
        request.studentId.eq(actorId)
      )
    )
    .all();

  const decodedResult = Result.all(
    requestRows.map((row) => decodeRowResult(convertedRequestRowSchema, row))
  );

  if (Result.isFailure(decodedResult)) {
    return Result.fail(decodedResult.failure);
  }

  const otherRequests = decodedResult.success;

  if (otherRequests.length > 0) {
    await tx.orm.public.ExternalPlacementRequest.where((request) =>
      and(
        request.status.in([...ongoingRequestStatuses]),
        request.id.in(otherRequests.map((row) => row.id))
      )
    ).updateAndCount({ decidedAt: confirmedAt, status: "withdrawn" });

    for (const other of otherRequests) {
      events.audits.push({
        action: "external.confirm.request_withdrawn",
        actorId: String(actorId),
        actorRole: "student",
        metadata: {
          previousStatus: other.status,
          requestSlug,
        },
        outcome: "done",
        reason: "Another external placement was confirmed.",
        targetId: other.slug,
        targetType: "external_placement_request",
      });
    }
  }

  return Result.succeed(otherRequests);
};

const confirmPlacementOnClient: (
  tx: TransactionClient,
  events: PlacementRecordedEvents,
  actorId: bigint,
  requestSlug: string
) => Promise<
  Result.Result<ConfirmSummaryRecord, RowDecodeError | PlacementError>
> = async (
  tx: TransactionClient,
  events: PlacementRecordedEvents,
  actorId: bigint,
  requestSlug: string
) => {
  const actorResult = await requireConfirmActor(tx, actorId);

  if (Result.isFailure(actorResult)) {
    return Result.fail(actorResult.failure);
  }

  const requestResult = await requireConfirmableRequest(
    tx,
    actorId,
    requestSlug
  );

  if (Result.isFailure(requestResult)) {
    return Result.fail(requestResult.failure);
  }

  const request = requestResult.success;

  const enrollmentResult = await requireConfirmEnrollment(
    tx,
    actorId,
    request.enrollmentId
  );

  if (Result.isFailure(enrollmentResult)) {
    return Result.fail(enrollmentResult.failure);
  }

  const { decodedEnrollment, enrollment } = enrollmentResult.success;

  const adviserResult = await resolveConfirmationAdviser(tx, enrollment);

  if (Result.isFailure(adviserResult)) {
    return Result.fail(adviserResult.failure);
  }

  const { adviser, adviserId } = adviserResult.success;

  if (adviserId === null || adviserId !== request.reviewedByAdviserId) {
    return Result.fail(
      conflictError("external_request_not_awaiting_confirmation")
    );
  }

  const confirmedAt = new Date();

  const placementResult = await createConfirmedPlacement(
    tx,
    actorId,
    request,
    decodedEnrollment,
    adviserId,
    confirmedAt
  );

  if (Result.isFailure(placementResult)) {
    return Result.fail(placementResult.failure);
  }

  const placement = placementResult.success;

  const otherRequestsResult = await withdrawOtherRequests(
    tx,
    events,
    actorId,
    request.id,
    request.slug,
    confirmedAt
  );

  if (Result.isFailure(otherRequestsResult)) {
    return Result.fail(otherRequestsResult.failure);
  }

  const otherRequests = otherRequestsResult.success;

  await tx.orm.public.ExternalPlacementRequest.select("id")
    .where({
      id: request.id,
      status: "approved",
      updatedAt: request.updatedAt,
    })
    .updateFirst({ decidedAt: confirmedAt, status: "confirmed" });

  const student = await tx.orm.public.User.select("email")
    .where({ id: actorId })
    .firstOrThrow();

  events.notices.push({
    dedupeKey: `placement:${placement.slug}`,
    recipient: { email: student.email, userId: String(actorId) },
    relatedId: placement.slug,
    relatedType: "placement",
    template: studentNoticeTemplates.placementConfirmed,
    variables: { company: request.company.registeredName },
  });
  auditDraft(events, {
    action: "external.confirm",
    actorId,
    metadata: {
      adviserName: adviser?.name ?? "Not assigned",
      closedApplicationCount: 0,
      closedApplicationSlugs: [],
      closedRequestCount: otherRequests.length,
      closedRequestSlugs: otherRequests.map((row) => row.slug),
      companyName: request.company.registeredName,
      companySlug: request.company.slug,
      confirmedAt: confirmedAt.toISOString(),
      placementSlug: placement.slug,
      positionTitle: request.positionTitle,
      requiredHoursSnapshot: placement.requiredHoursSnapshot,
      withdrawnOfferCount: 0,
      withdrawnOfferSlugs: [],
    },
    requestSlug: request.slug,
  });

  return Result.succeed({
    adviserName: adviser?.name ?? null,
    closedApplicationCount: 0,
    closedApplicationSlugs: [],
    closedRequestCount: otherRequests.length,
    closedRequestSlugs: otherRequests.map((row) => row.slug),
    companyName: request.company.registeredName,
    confirmedAt: confirmedAt.toISOString(),
    placementSlug: placement.slug,
    positionTitle: request.positionTitle,
    requiredHoursSnapshot: placement.requiredHoursSnapshot,
    withdrawnOfferCount: 0,
    withdrawnOfferSlugs: [],
  } satisfies ConfirmSummaryRecord);
};

const withdrawRequestOnClient: (
  tx: TransactionClient,
  events: PlacementRecordedEvents,
  actorId: bigint,
  input: WithdrawRepositoryInput
) => Promise<
  Result.Result<
    { companyName: string; positionTitle: string; previousStatus: string },
    RowDecodeError
  >
> = async (tx, events, actorId, input) => {
  const requestResult = await loadOwnedRequestBasicRow(
    tx,
    actorId,
    input.requestSlug
  );

  if (Result.isFailure(requestResult)) {
    return Result.fail(requestResult.failure);
  }

  const request = requestResult.success;

  if (request === null) {
    throw notFoundError("registration_request");
  }

  if (!isOneOf(withdrawableRequestStatuses, request.status)) {
    throw conflictError("external_withdraw_locked");
  }

  const withdrawnAt = new Date();
  await tx.orm.public.ExternalPlacementRequest.select("id")
    .where({ id: request.id, status: request.status })
    .updateFirst({ decidedAt: withdrawnAt, status: "withdrawn" });

  auditDraft(events, {
    action: "external.withdraw",
    actorId,
    metadata: {
      companyName: request.company.registeredName,
      previousStatus: request.status,
      positionTitle: request.positionTitle,
      withdrawnAt: withdrawnAt.toISOString(),
    },
    reason: input.reason.trim().length > 0 ? input.reason.trim() : null,
    requestSlug: request.slug,
  });

  return Result.succeed({
    companyName: request.company.registeredName,
    positionTitle: request.positionTitle,
    previousStatus: request.status,
  });
};

const discardDraftOnClient: (
  tx: TransactionClient,
  events: PlacementRecordedEvents,
  actorId: bigint,
  requestSlug: string
) => Promise<
  Result.Result<{ companyName: string; positionTitle: string }, RowDecodeError>
> = async (tx, events, actorId, requestSlug) => {
  const requestResult = await loadOwnedRequestBasicRow(
    tx,
    actorId,
    requestSlug
  );

  if (Result.isFailure(requestResult)) {
    return Result.fail(requestResult.failure);
  }

  const request = requestResult.success;

  if (request === null) {
    throw notFoundError("registration_request");
  }

  if (request.status !== "draft") {
    throw conflictError("external_draft_only_discardable");
  }

  await tx.orm.public.ExternalPlacementRequest.select("id")
    .where({ id: request.id })
    .deleteFirst();

  const companyDeletedResult = await cleanupDraftCompanyIfOrphan(tx, {
    companyId: request.company.id,
    studentId: actorId,
  });

  if (Result.isFailure(companyDeletedResult)) {
    return Result.fail(companyDeletedResult.failure);
  }

  const companyDeleted = companyDeletedResult.success;

  events.audits.push({
    action: "external.draft.discard",
    actorId: String(actorId),
    actorRole: "student",
    metadata: {
      companyName: request.company.registeredName,
      companySlug: request.company.slug,
      draftOnlyCompanyDeleted: companyDeleted,
      positionTitle: request.positionTitle,
    },
    outcome: "done",
    targetId: request.slug,
    targetType: "external_placement_request",
  });

  return Result.succeed({
    companyName: request.company.registeredName,
    positionTitle: request.positionTitle,
  });
};

const reviewCandidates = async (
  db: DatabaseClient,
  adviserId: bigint,
  slug?: string
) => {
  const requests = await db.orm.public.ExternalPlacementRequest.select(
    "slug",
    "studentId",
    "positionTitle",
    "supervisorName",
    "supervisorContact",
    "workLocation",
    "schedule"
  )
    .include("student", (student) => student.select("name"))
    .include("company", (company) => company.select("registeredName"))
    .include("enrollment")
    .include("proofOfAcceptanceFile", (file) =>
      file.select("uploadedById", "originalFilename", "storageKey")
    )
    .where((request) =>
      and(
        slug === undefined ? request.slug.neq("") : request.slug.eq(slug),
        request.status.in(["submitted", "under_review"]),
        request.companyReviewStatus.in(["approved", "not_required"]),
        request.company.some((company) =>
          and(
            company.status.eq("verified"),
            company.archivedAt.eq(null),
            company.suspendedAt.eq(null),
            company.mergedIntoId.eq(null)
          )
        ),
        request.proofOfAcceptanceFile.some((file) =>
          file.scanStatus.eq("clean")
        ),
        request.enrollment.some((enrollment) =>
          and(
            enrollment.status.eq("enrolled"),
            enrollment.term.some((term) =>
              and(
                term.status.eq("active"),
                term.adviserAssignments.some((assignment) =>
                  and(
                    assignment.adviserId.eq(adviserId),
                    assignment.status.eq("active")
                  )
                )
              )
            ),
            enrollment.program.some((program) => program.status.eq("active"))
          )
        )
      )
    )
    .all();

  return requests;
};

const assignedReviews = async (
  db: DatabaseClient,
  adviserId: bigint,
  requests: Awaited<ReturnType<typeof reviewCandidates>>
) => {
  const rows = [];
  const scopePositions: number[] = [];
  const scopes: AdviserScope[] = [];

  requests.forEach((row, index) => {
    if (row.enrollment !== null) {
      scopePositions.push(index);
      scopes.push({
        programId: row.enrollment.programId,
        sectionId: row.enrollment.sectionId,
        termId: row.enrollment.termId,
        yearLevel: row.enrollment.yearLevel,
      });
    }
  });

  const assignedResult = await adviserIdsForScopes(db, scopes);

  if (Result.isFailure(assignedResult)) {
    return Result.fail(assignedResult.failure);
  }

  const assignedByRequest = new Map<number, bigint | null>();

  scopePositions.forEach((requestIndex, scopeIndex) => {
    assignedByRequest.set(
      requestIndex,
      assignedResult.success[scopeIndex] ?? null
    );
  });

  for (const [index, row] of requests.entries()) {
    if (
      !row.enrollment ||
      row.student === null ||
      row.company === null ||
      row.proofOfAcceptanceFile === null ||
      row.enrollment.studentId !== row.studentId ||
      row.proofOfAcceptanceFile.uploadedById !== row.studentId ||
      row.supervisorName === null ||
      row.supervisorName === "" ||
      row.supervisorContact === null ||
      row.supervisorContact === ""
    ) {
      continue;
    }

    const assigned = assignedByRequest.get(index) ?? null;

    if (assigned === null) {
      continue;
    }

    if (assigned === adviserId) {
      rows.push({
        slug: row.slug,
        student: row.student.name,
        studentId: String(row.studentId),
        company: row.company.registeredName,
        positionTitle: row.positionTitle,
        supervisor: row.supervisorName,
        contact: row.supervisorContact,
        location: row.workLocation ?? "",
        schedule: row.schedule ?? "",
        proof: row.proofOfAcceptanceFile.originalFilename,
        storageKey: row.proofOfAcceptanceFile.storageKey,
      });
    }
  }

  return Result.succeed(rows);
};

const approveOnClient = async (
  tx: DatabaseClient,
  input: { actor: Actor; requestSlug: string }
) => {
  const events = createPlacementRecordedEvents();

  const adviserId = requireBigInt(input.actor.userId, "student_record_missing");

  const row = await tx.orm.public.ExternalPlacementRequest.select("studentId")
    .where({ slug: input.requestSlug })
    .first();

  if (row === null) {
    return Result.fail(notFoundError("registration_request"));
  }

  const active = await requireConfirmActor(tx, row.studentId);

  if (Result.isFailure(active)) {
    return Result.fail(active.failure);
  }

  const checked = await requireConfirmableRequest(
    tx,
    row.studentId,
    input.requestSlug,
    true
  );

  if (Result.isFailure(checked)) {
    return Result.fail(checked.failure);
  }

  const request = checked.success;

  const scope = await requireConfirmEnrollment(
    tx,
    row.studentId,
    request.enrollmentId
  );

  if (Result.isFailure(scope)) {
    return Result.fail(scope.failure);
  }

  const assigned = await adviserIdForScope(tx, scope.success.enrollment);

  if (Result.isFailure(assigned)) {
    return Result.fail(assigned.failure);
  }

  if (
    assigned.success !== adviserId ||
    request.supervisorName === null ||
    request.supervisorName === "" ||
    request.supervisorContact === null ||
    request.supervisorContact === ""
  ) {
    return Result.fail(notFoundError("registration_request"));
  }

  await tx.orm.public.ExternalPlacementRequest.where({
    id: request.id,
    status: request.status,
    updatedAt: request.updatedAt,
  }).updateFirst({
    status: "approved",
    reviewedByAdviserId: adviserId,
    decidedAt: new Date(),
  });
  events.audits.push({
    action: "external.approve",
    actorId: input.actor.userId,
    actorRole: "adviser",
    metadata: {},
    outcome: "done",
    targetId: request.slug,
    targetType: "external_placement_request",
  });

  return Result.succeed(toPlacementWriteOutcome(request.positionTitle, events));
};

const buildPrismaExternalRegistrationRepository = (db: Database) => ({
  listRequests: (studentId: string) =>
    dbResultCall("read_external_requests", async () => {
      const id = requireBigInt(studentId, "student_record_missing");

      const requestRows = await db.orm.public.ExternalPlacementRequest.select(
        "companyReviewStatus",
        "positionTitle",
        "slug",
        "status",
        "submittedAt",
        "updatedAt"
      )
        .include("company", (company) => company.select("registeredName"))
        .orderBy((request) => request.updatedAt.desc())
        .where({ studentId: id })
        .all();

      return Result.map(
        Result.all(
          requestRows.map((row) =>
            decodeRowResult(externalRequestListRowSchema, row)
          )
        ),
        (rows) =>
          rows.map(
            (row) =>
              ({
                companyName: row.company.registeredName,
                companyReviewStatus: row.companyReviewStatus,
                positionTitle: row.positionTitle,
                slug: row.slug,
                status: row.status,
                submittedAt: iso(row.submittedAt),
                updatedAt: row.updatedAt.toISOString(),
              }) satisfies RequestListRecord
          )
      );
    }),

  findOngoingPlacement: (studentId: string) =>
    dbResultCall("check_placement", async () => {
      const id = requireBigInt(studentId, "student_record_missing");

      const row = await db.orm.public.Placement.select("status")
        .include("company", (company) => company.select("registeredName"))
        .orderBy((placement) => placement.confirmedAt.desc())
        .where((placement) =>
          and(
            placement.status.in([...ongoingPlacementStatuses]),
            placement.studentId.eq(id)
          )
        )
        .first();

      if (row === null) {
        return Result.succeed<OngoingPlacementRecord | null>(null);
      }

      return Result.map(
        decodeRowResult(ongoingPlacementRowSchema, row),
        (decoded) =>
          ({
            companyName: decoded.company.registeredName,
            status: decoded.status,
          }) satisfies OngoingPlacementRecord
      );
    }),

  findOngoingRequest: (studentId: string) =>
    dbResultCall("check_ongoing_registration", async () => {
      const id = requireBigInt(studentId, "student_record_missing");

      const row = await db.orm.public.ExternalPlacementRequest.select(
        "companyReviewStatus",
        "positionTitle",
        "slug",
        "status"
      )
        .include("company", (company) => company.select("registeredName"))
        .orderBy((request) => request.updatedAt.desc())
        .where((request) =>
          and(
            request.status.in([...ongoingRequestStatuses]),
            request.studentId.eq(id)
          )
        )
        .first();

      if (row === null) {
        return Result.succeed<OngoingRequestRecord | null>(null);
      }

      return Result.map(
        decodeRowResult(ongoingExternalRequestRowSchema, row),
        (decoded) =>
          ({
            companyName: decoded.company.registeredName,
            companyReviewStatus: decoded.companyReviewStatus,
            positionTitle: decoded.positionTitle,
            slug: decoded.slug,
            status: decoded.status,
          }) satisfies OngoingRequestRecord
      );
    }),

  studentPublicKey: (studentId: string) =>
    dbResultCall("read_account_key", async () => {
      const id = requireBigInt(studentId, "student_record_missing");

      const row = await db.orm.public.User.select("slug").where({ id }).first();

      return row === null
        ? Result.succeed<string | null>(null)
        : Result.map(
            decodeRowResult(slugRowSchema, row),
            (decoded) => decoded.slug
          );
    }),

  listVerifiedCompanyCandidates: () =>
    dbResultCall("search_verified_companies", async () => {
      const rows = await db.orm.public.Company.select(
        "address",
        "contactEmail",
        "contactPhone",
        "description",
        "industry",
        "registeredName",
        "slug",
        "website"
      )
        .orderBy((company) => company.registeredName.asc())
        .where(activeCompanyWhere)
        .all();

      return Result.all(rows.map((row) => mapVerifiedCompany(row)));
    }),

  getVerifiedCompanyCandidate: (companySlug: string) =>
    dbResultCall("read_verified_company", async () => {
      const row = await db.orm.public.Company.select(
        "address",
        "contactEmail",
        "contactPhone",
        "description",
        "industry",
        "registeredName",
        "slug",
        "website"
      )
        .where({ ...activeCompanyWhere, slug: companySlug })
        .first();

      return row === null
        ? Result.succeed<VerifiedCompanyRecord | null>(null)
        : mapVerifiedCompany(row);
    }),

  getProofFileRecord: (fileSlug: string) =>
    dbResultCall("read_uploaded_file", async () => {
      const fileRow = await db.orm.public.File.select(
        "mimeType",
        "originalFilename",
        "scanStatus",
        "sizeBytes",
        "slug",
        "storageKey",
        "uploadedById"
      )
        .where({ slug: fileSlug })
        .first();

      if (fileRow === null) {
        return Result.succeed<ProofFileRecord | null>(null);
      }

      return Result.map(
        decodeRowResult(proofFileRowSchema, fileRow),
        (file) =>
          ({
            fileName: file.originalFilename,
            mimeType: file.mimeType,
            scanStatus: file.scanStatus,
            sizeBytes: Number(file.sizeBytes),
            slug: file.slug,
            storageKey: file.storageKey,
            uploadedById: String(file.uploadedById),
          }) satisfies ProofFileRecord
      );
    }),

  recordProofFile: (input: {
    actor: Actor;
    checksumSha256: string | null;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
  }) =>
    dbResultCall("record_proof", async () => {
      const events = createPlacementRecordedEvents();

      const actorId = requireBigInt(
        input.actor.userId,
        "student_record_missing"
      );

      return Result.map(
        await runOnClient(db, async (tx) => {
          const created = await tx.orm.public.File.select(
            "scanStatus",
            "slug"
          ).create({
            checksumSha256: input.checksumSha256,
            mimeType: input.mimeType,
            originalFilename: input.fileName,
            scanStatus: "pending",
            sizeBytes: BigInt(input.sizeBytes),
            slug: randomUUID(),
            storageKey: input.storageKey,
            uploadedById: actorId,
          });

          events.audits.push({
            action: "document.upload",
            actorId: String(actorId),
            actorRole: "student",
            metadata: {
              sizeBytes: input.sizeBytes,
              type: "company_acceptance",
            },
            outcome: "done",
            targetId: created.slug,
            targetType: "file",
          });

          return Result.succeed({
            documentId: created.slug,
            scanStatus: created.scanStatus,
          });
        }),
        (value) => toPlacementWriteOutcome(value, events)
      );
    }),

  getDetail: (studentId: string, requestSlug: string) =>
    dbResultCall(
      "read_registration_request",
      async () => await requestDetailFor(db, studentId, requestSlug)
    ),

  getProofDownload: (
    studentId: string,
    requestSlug: string,
    fileSlug: string | null = null
  ) =>
    dbResultCall(
      "read_proof_file",
      async () => await proofDownloadFor(db, studentId, requestSlug, fileSlug)
    ),

  createDraft: (input: CreateDraftRepositoryInput) =>
    dbResultCall("save_draft", async () => {
      const events = createPlacementRecordedEvents();

      const actorId = requireBigInt(
        input.actor.userId,
        "student_record_missing"
      );

      return Result.map(
        await runOnClient(
          db,
          async (tx) => await createDraftOnClient(tx, events, actorId, input)
        ),
        (value) => toPlacementWriteOutcome(value, events)
      );
    }),

  saveCompanyStep: (input: SaveCompanyRepositoryInput) =>
    dbResultCall("save_company_details", async () => {
      const events = createPlacementRecordedEvents();

      const actorId = requireBigInt(
        input.actor.userId,
        "student_record_missing"
      );

      return Result.map(
        await runOnClient(
          db,
          async (tx) => await saveCompanyOnClient(tx, events, actorId, input)
        ),
        (value) => toPlacementWriteOutcome(value, events)
      );
    }),

  saveInternshipStep: (input: SaveInternshipRepositoryInput) =>
    dbResultCall("save_internship_details", async () => {
      const events = createPlacementRecordedEvents();

      const actorId = requireBigInt(
        input.actor.userId,
        "student_record_missing"
      );

      return Result.map(
        await runOnClient(db, async (tx) => {
          const requestResult = await requireEditableRequest(
            tx,
            actorId,
            input.requestSlug
          );

          if (Result.isFailure(requestResult)) {
            return Result.fail(requestResult.failure);
          }

          const request = requestResult.success;

          const metadata: ExternalRequestMetadata = {
            ...input.metadata,
            allowance: input.internship.allowance,
          };

          await tx.orm.public.ExternalPlacementRequest.select("id")
            .where({ id: request.id })
            .updateFirst({
              expectedEndDate: dateValue(input.internship.expectedEndDate),
              expectedStartDate: dateValue(input.internship.expectedStartDate),
              positionTitle: input.internship.positionTitle,
              responsibilities: input.internship.responsibilities,
              schedule: input.internship.schedule,
              studentNotes: encodeStudentNotes(metadata, input.notes),
              workArrangement: "onsite",
              workLocation: input.internship.workLocation,
            });

          auditDraft(events, {
            action: "external.internship.save",
            actorId,
            metadata: {
              allowance: input.internship.allowance,
              expectedEndDate: input.internship.expectedEndDate,
              expectedStartDate: input.internship.expectedStartDate,
              positionTitle: input.internship.positionTitle,
              workLocation: input.internship.workLocation,
            },
            requestSlug: request.slug,
          });

          return Result.succeed({ requestSlug: request.slug });
        }),
        (value) => toPlacementWriteOutcome(value, events)
      );
    }),

  saveSupervisorStep: (input: SaveSupervisorRepositoryInput) =>
    dbResultCall("save_supervisor_details", async () => {
      const events = createPlacementRecordedEvents();

      const actorId = requireBigInt(
        input.actor.userId,
        "student_record_missing"
      );

      return Result.map(
        await runOnClient(db, async (tx) => {
          const requestResult = await requireEditableRequest(
            tx,
            actorId,
            input.requestSlug
          );

          if (Result.isFailure(requestResult)) {
            return Result.fail(requestResult.failure);
          }

          const request = requestResult.success;

          const metadata: ExternalRequestMetadata = {
            ...input.metadata,
            supervisorAdditionalContact:
              input.supervisor.supervisorAdditionalContact,
            supervisorDepartment: input.supervisor.supervisorDepartment,
            supervisorEmail: input.supervisor.supervisorEmail,
            supervisorPhone: input.supervisor.supervisorPhone,
            supervisorPosition: input.supervisor.supervisorPosition,
          };

          await tx.orm.public.ExternalPlacementRequest.select("id")
            .where({ id: request.id })
            .updateFirst({
              studentNotes: encodeStudentNotes(metadata, input.notes),
              supervisorContact: input.supervisorContact,
              supervisorName: input.supervisor.supervisorName,
            });

          auditDraft(events, {
            action: "external.supervisor.save",
            actorId,
            metadata: {
              supervisorName: input.supervisor.supervisorName,
              supervisorPosition: input.supervisor.supervisorPosition,
            },
            requestSlug: request.slug,
          });

          return Result.succeed({ requestSlug: request.slug });
        }),
        (value) => toPlacementWriteOutcome(value, events)
      );
    }),

  saveDocumentsStep: (input: SaveDocumentsRepositoryInput) =>
    dbResultCall("save_acceptance_evidence", async () => {
      const events = createPlacementRecordedEvents();

      const actorId = requireBigInt(
        input.actor.userId,
        "student_record_missing"
      );

      return Result.map(
        await runOnClient(
          db,
          async (tx) => await saveDocumentsOnClient(tx, events, actorId, input)
        ),
        (value) => toPlacementWriteOutcome(value, events)
      );
    }),

  submitRequest: (input: SubmitRepositoryInput) =>
    dbResultCall("submit_registration", async () => {
      const events = createPlacementRecordedEvents();

      const actorId = requireBigInt(
        input.actor.userId,
        "student_record_missing"
      );

      return Result.map(
        await runOnClient(
          db,
          async (tx) => await submitRequestOnClient(tx, events, actorId, input)
        ),
        (value) => toPlacementWriteOutcome(value, events)
      );
    }),

  withdrawRequest: (input: WithdrawRepositoryInput) =>
    dbResultCall("withdraw_request", async () => {
      const events = createPlacementRecordedEvents();

      const actorId = requireBigInt(
        input.actor.userId,
        "student_record_missing"
      );

      return Result.map(
        await runOnClient(
          db,
          async (tx) =>
            await withdrawRequestOnClient(tx, events, actorId, input)
        ),
        (value) => toPlacementWriteOutcome(value, events)
      );
    }),

  reviews: (userId: string, slug?: string) =>
    dbResultCall("read_registration_request", async () => {
      const adviserId = requireBigInt(userId, "student_record_missing");

      const requests = await reviewCandidates(db, adviserId, slug);

      return await assignedReviews(db, adviserId, requests);
    }),
  approveRequest: (input: { actor: Actor; requestSlug: string }) =>
    dbResultCall(
      "submit_registration",
      async () => await approveOnClient(db, input)
    ),
  confirmPlacement: (input: { actor: Actor; requestSlug: string }) =>
    dbResultCall("confirm_external_placement", async () => {
      const events = createPlacementRecordedEvents();

      const actorId = requireBigInt(
        input.actor.userId,
        "student_record_missing"
      );

      return Result.map(
        await runOnClient(
          db,
          async (tx) =>
            await confirmPlacementOnClient(
              tx,
              events,
              actorId,
              input.requestSlug
            )
        ),
        (value) => toPlacementWriteOutcome(value, events)
      );
    }),

  discardDraft: (input: { actor: Actor; requestSlug: string }) =>
    dbResultCall("discard_draft", async () => {
      const events = createPlacementRecordedEvents();

      const actorId = requireBigInt(
        input.actor.userId,
        "student_record_missing"
      );

      return Result.map(
        await runOnClient(
          db,
          async (tx) =>
            await discardDraftOnClient(tx, events, actorId, input.requestSlug)
        ),
        (value) => toPlacementWriteOutcome(value, events)
      );
    }),

  getEditRecord: (studentId: string, requestSlug: string) =>
    dbResultCall("read_registration_request", async () => {
      const id = requireBigInt(studentId, "student_record_missing");

      const row = await requestQuery(db)
        .where({ slug: requestSlug, studentId: id })
        .first();

      if (row === null) {
        return Result.succeed<Result.Result.Success<
          ReturnType<typeof mapDetail>
        > | null>(null);
      }

      return Result.flatMap(
        decodeRowResult(requestDetailRowSchemaCurrent, row),
        (decoded) => mapDetail(decoded, [], [], [], [])
      );
    }),
});

export const createPrismaExternalRegistrationRepository = () =>
  repositoryOnActiveDatabase(buildPrismaExternalRegistrationRepository);
