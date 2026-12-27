import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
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
import type { DatabaseClient } from "@core/shared/transaction";
import type { Schema } from "effect";
import { Effect, Predicate, Result } from "effect";

import { asPlacementError } from "./persistence-errors";
import {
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
    if ("code" in current && Predicate.isString(current["code"])) {
      return current["code"] === "P2002"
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

type RequestDetailRow = Schema.Schema.Type<
  typeof externalRequestDetailRowSchema
>;

type RequestBasicRow = Schema.Schema.Type<typeof externalRequestBasicRowSchema>;

const requireBigInt = (value: string, reason: PlacementValidationReason) => {
  const parsed = toBigIntId(value);

  if (parsed === null) {
    throw validationError(reason);
  }

  return parsed;
};

const iso = (value: Date | null | undefined) =>
  value === null || value === undefined ? null : value.toISOString();

const dateInput = (value: Date | null | undefined) =>
  value === null || value === undefined ? "" : value.toISOString().slice(0, 10);

const dateValue = (value: string | null | undefined) => {
  if (value === null || value === undefined || value.trim().length === 0) {
    return null;
  }

  return new Date(`${value.trim()}T00:00:00.000Z`);
};

const allowedProofMimeTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

const historyMetadataOf = (value: Prisma.JsonObject | null) => {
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

const requestSelect = {
  adviserReviewReason: true,
  company: {
    select: {
      address: true,
      archivedAt: true,
      companyRepresentatives: {
        orderBy: { createdAt: "desc" as const },
        select: {
          email: true,
          fullName: true,
          jobTitle: true,
          phoneNumber: true,
          status: true,
        },
        take: 1,
        where: { isAuthorizedRepresentative: true, status: "active" as const },
      },
      contactEmail: true,
      contactPhone: true,
      description: true,
      id: true,
      industry: true,
      mergedIntoId: true,
      registeredName: true,
      slug: true,
      source: true,
      status: true,
      submittedById: true,
      suspendedAt: true,
      website: true,
    },
  },
  companyId: true,
  companyReviewStatus: true,
  createdAt: true,
  decidedAt: true,
  enrollmentId: true,
  expectedEndDate: true,
  expectedStartDate: true,
  id: true,
  managerReviewReason: true,
  placement: {
    select: {
      adviser: { select: { name: true } },
      confirmedAt: true,
      requiredHoursSnapshot: true,
      slug: true,
      status: true,
    },
  },
  positionTitle: true,
  proofOfAcceptanceFile: {
    select: {
      id: true,
      mimeType: true,
      originalFilename: true,
      scanStatus: true,
      sizeBytes: true,
      slug: true,
      storageKey: true,
      uploadedById: true,
    },
  },
  proofOfAcceptanceFileId: true,
  responsibilities: true,
  reviewedByAdviserId: true,
  reviewedByManagerId: true,
  schedule: true,
  slug: true,
  status: true,
  studentNotes: true,
  submittedAt: true,
  supervisorContact: true,
  supervisorName: true,
  updatedAt: true,
  workArrangement: true,
  workLocation: true,
} as const;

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

const requestBasicSelect = {
  companyId: true,
  companyReviewStatus: true,
  company: {
    select: {
      address: true,
      companyRepresentatives: {
        orderBy: { createdAt: "desc" as const },
        select: {
          email: true,
          fullName: true,
          jobTitle: true,
          phoneNumber: true,
          status: true,
        },
        take: 1,
        where: { isAuthorizedRepresentative: true, status: "active" as const },
      },
      description: true,
      id: true,
      industry: true,
      registeredName: true,
      slug: true,
      source: true,
      status: true,
      submittedById: true,
      website: true,
      archivedAt: true,
      mergedIntoId: true,
      suspendedAt: true,
      contactEmail: true,
      contactPhone: true,
    },
  },
  expectedEndDate: true,
  expectedStartDate: true,
  id: true,
  managerReviewReason: true,
  positionTitle: true,
  proofOfAcceptanceFile: {
    select: {
      id: true,
      mimeType: true,
      originalFilename: true,
      scanStatus: true,
      sizeBytes: true,
      slug: true,
      storageKey: true,
      uploadedById: true,
    },
  },
  proofOfAcceptanceFileId: true,
  responsibilities: true,
  reviewedByAdviserId: true,
  reviewedByManagerId: true,
  schedule: true,
  slug: true,
  status: true,
  studentNotes: true,
  submittedAt: true,
  supervisorContact: true,
  supervisorName: true,
  workArrangement: true,
  workLocation: true,
  adviserReviewReason: true,
  decidedAt: true,
  createdAt: true,
  updatedAt: true,
  enrollmentId: true,
} as const;

const loadOwnedRequestBasicRow: (
  client: TransactionClient,
  studentId: bigint,
  slug: string
) => Promise<Result.Result<RequestBasicRow | null, RowDecodeError>> = async (
  client: TransactionClient,
  studentId: bigint,
  slug: string
) => {
  const row = await client.externalPlacementRequest.findFirst({
    select: requestBasicSelect,
    where: { slug, studentId },
  });

  return row === null
    ? Result.succeed(null)
    : decodeRowResult(externalRequestBasicRowSchema, row);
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
  const company = await tx.company.findUnique({
    select: {
      address: true,
      id: true,
      registeredName: true,
      slug: true,
      source: true,
      status: true,
      submittedById: true,
    },
    where: { id: input.companyId },
  });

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
    tx.externalPlacementRequest.count({ where: { companyId } }),
    tx.placement.count({ where: { companyId } }),
    tx.posting.count({ where: { companyId } }),
    tx.companyDocument.count({ where: { companyId } }),
    tx.companyVerificationReview.count({ where: { companyId } }),
    tx.employerClaim.count({ where: { companyId } }),
    tx.companyChangeRequest.count({ where: { companyId } }),
    tx.companyComplaint.count({ where: { companyId } }),
  ]);

  if (
    requests +
      placements +
      postings +
      documents +
      reviews +
      claims +
      changes +
      complaints >
    0
  ) {
    return Result.succeed(false);
  }

  await tx.company.delete({ where: { id: companyId } });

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
  const fileRow = await client.file.findUnique({
    select: {
      id: true,
      mimeType: true,
      originalFilename: true,
      scanStatus: true,
      sizeBytes: true,
      slug: true,
      storageKey: true,
      uploadedById: true,
    },
    where: { slug: input.fileSlug },
  });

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
    input.sectionId === null
      ? [{ sectionId: null }]
      : [{ sectionId: null }, { sectionId: input.sectionId }];

  const assignmentRows = await client.adviserAssignment.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      adviserId: true,
      programId: true,
      sectionId: true,
      yearLevel: true,
    },
    where: {
      AND: [
        { OR: sectionMatches },
        { programId: input.programId },
        { OR: [{ yearLevel: null }, { yearLevel: input.yearLevel }] },
      ],
      status: "active",
      adviser: {
        role: "adviser",
        status: "active",
        archivedAt: null,
        banned: false,
      },
      termId: input.termId,
    },
  });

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

  const versionFiles = await db.file.findMany({
    select: {
      mimeType: true,
      originalFilename: true,
      scanStatus: true,
      sizeBytes: true,
      slug: true,
    },
    where: {
      mimeType: { in: [...allowedProofMimeTypes] },
      slug: { in: versionSlugs },
      uploadedById: studentId,
    },
  });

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

  const rowInput = await db.externalPlacementRequest.findFirst({
    select: requestSelect,
    where: { slug: requestSlug, studentId: id },
  });

  if (rowInput === null) {
    return Result.succeed(null);
  }

  const decodedRowResult = decodeRowResult(
    externalRequestDetailRowSchema,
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
    db.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        action: true,
        createdAt: true,
        newValues: true,
        reason: true,
      },
      where: {
        entitySlug: requestSlug,
        entityType: "external_placement_request",
      },
    }),
    db.application.findMany({
      orderBy: { appliedAt: "desc" },
      select: {
        interviewRounds: {
          where: { cancelledAt: null, startsAt: { gt: new Date() } },
          orderBy: { startsAt: "asc" },
          select: { startsAt: true },
        },
        posting: {
          select: {
            company: { select: { registeredName: true } },
            positionTitle: true,
          },
        },
        slug: true,
        status: true,
      },
      where: {
        status: { in: [...competingApplicationStatuses] },
        studentId: id,
      },
    }),
    db.offer.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        application: { select: { slug: true } },
        slug: true,
        status: true,
      },
      where: {
        application: { studentId: id },
        status: "pending",
      },
    }),
    db.externalPlacementRequest.findMany({
      orderBy: { updatedAt: "desc" },
      select: {
        company: { select: { registeredName: true } },
        slug: true,
        status: true,
      },
      where: {
        id: { not: row.id },
        status: { in: [...ongoingRequestStatuses] },
        studentId: id,
      },
    }),
    db.enrollment.findFirst({
      orderBy: { enrolledAt: "desc" },
      select: { program: { select: { requiredHoursDefault: true } } },
      where: {
        status: "enrolled",
        studentId: id,
        term: { status: "active" },
      },
    }),
    db.user.findUnique({
      select: { institutionId: true },
      where: { id },
    }),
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
  entries: readonly { newValues: Prisma.JsonObject | null }[]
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

  const rowInput = await db.externalPlacementRequest.findFirst({
    select: {
      proofOfAcceptanceFile: {
        select: {
          mimeType: true,
          originalFilename: true,
          scanStatus: true,
          sizeBytes: true,
          slug: true,
          storageKey: true,
          uploadedById: true,
        },
      },
    },
    where: { slug: requestSlug, studentId: id },
  });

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

  const auditRows = await db.auditLog.findMany({
    select: { newValues: true },
    where: {
      action: "external.proof.replace",
      entitySlug: requestSlug,
      entityType: "external_placement_request",
    },
  });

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

  const fileRow = await db.file.findUnique({
    select: {
      mimeType: true,
      originalFilename: true,
      scanStatus: true,
      sizeBytes: true,
      slug: true,
      storageKey: true,
      uploadedById: true,
    },
    where: { slug: fileSlug },
  });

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
  const setting = await tx.programCohortSettings.findUnique({
    where: {
      termId_programId: {
        programId: enrollment.programId,
        termId: enrollment.termId,
      },
    },
  });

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
  const ongoingPlacement = await tx.placement.findFirst({
    select: { id: true },
    where: {
      status: { in: [...ongoingPlacementStatuses] },
      studentId: actorId,
    },
  });

  if (ongoingPlacement !== null) {
    throw conflictError("external_ongoing_placement_blocks_registration");
  }

  const ongoingRequest = await tx.externalPlacementRequest.findFirst({
    select: { slug: true },
    where: {
      status: { in: [...ongoingRequestStatuses] },
      studentId: actorId,
    },
  });

  if (ongoingRequest !== null) {
    throw conflictError("external_ongoing_registration_exists");
  }

  const user = await tx.user.findUnique({
    select: { institutionId: true, role: true, status: true },
    where: { id: actorId },
  });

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

  const enrollment = await tx.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: { id: true },
    where: {
      status: "enrolled",
      studentId: actorId,
      term: { status: "active" },
    },
  });

  let companyId: bigint;
  let companyStatus: string;
  let companyName: string;

  if (input.companyMode === "verified") {
    const candidate = await tx.company.findFirst({
      select: { id: true },
      where: { slug: input.companySlug ?? "" },
    });

    if (candidate !== null) {
      await tx.$queryRaw`SELECT id FROM companies WHERE id = ${candidate.id} FOR SHARE`;
    }

    const company = await tx.company.findFirst({
      select: { id: true, registeredName: true, status: true },
      where: {
        ...activeCompanyWhere,
        slug: input.companySlug ?? "",
      },
    });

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

    const created = await tx.company.create({
      data: {
        ...verifiedCompanyData(input.company),
        institutionId: user.institutionId,
        slug: randomUUID(),
        source: "student_submitted",
        status: "draft",
        submittedById: actorId,
      },
      select: { id: true, registeredName: true, status: true },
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

  const created = await tx.externalPlacementRequest.create({
    data: {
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
    },
    select: { id: true, slug: true },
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
    const company = await tx.company.findFirst({
      select: { id: true, registeredName: true },
      where: {
        ...activeCompanyWhere,
        slug: input.companySlug ?? "",
      },
    });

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
    const current = await tx.company.findFirst({
      select: {
        id: true,
        source: true,
        status: true,
        submittedById: true,
      },
      where: { slug: input.updateCompanySlug },
    });

    if (
      current === null ||
      current.id !== request.companyId ||
      current.source !== "student_submitted" ||
      current.status === "verified" ||
      current.submittedById !== actorId
    ) {
      throw conflictError("external_company_edit_locked");
    }

    const updated = await tx.company.update({
      data: verifiedCompanyData(input.company),
      select: { id: true, registeredName: true },
      where: { id: current.id },
    });

    return {
      companyId: updated.id,
      companyName: updated.registeredName,
      companyReviewStatus: null,
    } satisfies SavedCompanyDetails;
  }

  const user = await tx.user.findUnique({
    select: { institutionId: true },
    where: { id: actorId },
  });

  if (user === null || user.institutionId === null) {
    throw validationError("external_student_school_record_company");
  }

  const created = await tx.company.create({
    data: {
      ...verifiedCompanyData(input.company),
      institutionId: user.institutionId,
      slug: randomUUID(),
      source: "student_submitted",
      status: "draft",
      submittedById: actorId,
    },
    select: { id: true, registeredName: true },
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

  await tx.externalPlacementRequest.update({
    data: {
      companyId: saved.companyId,
      companyReviewStatus: saved.companyReviewStatus,
      studentNotes: encodeStudentNotes(metadata, input.notes),
    },
    select: { id: true },
    where: { id: request.id },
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

  await tx.externalPlacementRequest.update({
    data: {
      proofOfAcceptanceFileId: nextFileId,
      studentNotes: encodeStudentNotes(metadata, input.notes),
    },
    select: { id: true },
    where: { id: request.id },
  });

  const activeFile =
    input.proofFileSlug === null
      ? request.proofOfAcceptanceFile
      : await tx.file.findUnique({
          select: { slug: true },
          where: { slug: input.proofFileSlug },
        });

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
    const fresh = await tx.company.findFirst({
      select: { id: true, status: true },
      where: { ...activeCompanyWhere, id: request.company.id },
    });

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

  const ongoingPlacement = await tx.placement.findFirst({
    select: { id: true },
    where: {
      status: { in: [...ongoingPlacementStatuses] },
      studentId: actorId,
    },
  });

  if (ongoingPlacement !== null) {
    throw conflictError("external_ongoing_placement_blocks_registration");
  }

  const otherRequest = await tx.externalPlacementRequest.findFirst({
    select: { slug: true },
    where: {
      id: { not: request.id },
      status: { in: [...ongoingRequestStatuses] },
      studentId: actorId,
    },
  });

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
    await tx.company.update({
      data: { status: "pending_verification" },
      select: { id: true },
      where: {
        id: company.id,
        submittedById: actorId,
        employerUserId: null,
        status: { in: ["draft", "needs_revision"] },
      },
    });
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

  await tx.externalPlacementRequest.update({
    data: {
      adviserReviewReason: null,
      companyReviewStatus: review.companyReviewStatus,
      decidedAt: null,
      managerReviewReason: review.nextManagerReviewReason,
      reviewedByAdviserId: null,
      reviewedByManagerId: review.nextReviewedByManagerId,
      status: "submitted",
      studentNotes: encodeStudentNotes(nextMetadata, input.notes),
      submittedAt,
    },
    select: { id: true },
    where: { id: request.id },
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
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${actorId} FOR UPDATE`;

  const userRow = await tx.user.findUnique({
    select: {
      archivedAt: true,
      banned: true,
      role: true,
      status: true,
    },
    where: { id: actorId },
  });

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

  await tx.$queryRaw`SELECT id FROM companies WHERE id = ${request.companyId} FOR SHARE`;

  const freshCompany = await tx.company.findUnique({
    select: {
      archivedAt: true,
      mergedIntoId: true,
      status: true,
      suspendedAt: true,
    },
    where: { id: request.companyId },
  });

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
  const ongoingPlacement = await tx.placement.findFirst({
    select: { id: true },
    where: {
      status: { in: [...ongoingPlacementStatuses] },
      studentId: actorId,
    },
  });

  if (ongoingPlacement !== null) {
    throw conflictError("external_ongoing_placement_exists");
  }

  const enrollment = await tx.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: {
      id: true,
      programId: true,
      program: {
        select: { requiredHoursDefault: true, status: true },
      },
      sectionId: true,
      termId: true,
      yearLevel: true,
    },
    where: {
      id: enrollmentId ?? 0n,
      status: "enrolled",
      studentId: actorId,
      term: { status: "active" },
    },
  });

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

  const adviserRow = await tx.user.findUnique({
    select: { name: true },
    where: { id: adviserId },
  });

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

  const placementRow = await tx.placement.create({
    data: {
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
    },
    select: { slug: true, requiredHoursSnapshot: true },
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
  const requestRows = await tx.externalPlacementRequest.findMany({
    orderBy: { updatedAt: "desc" },
    select: { id: true, slug: true, status: true },
    where: {
      id: { not: requestId },
      status: { in: [...ongoingRequestStatuses] },
      studentId: actorId,
    },
  });

  const decodedResult = Result.all(
    requestRows.map((row) => decodeRowResult(convertedRequestRowSchema, row))
  );

  if (Result.isFailure(decodedResult)) {
    return Result.fail(decodedResult.failure);
  }

  const otherRequests = decodedResult.success;

  if (otherRequests.length > 0) {
    await tx.externalPlacementRequest.updateMany({
      data: { decidedAt: confirmedAt, status: "withdrawn" },
      where: {
        status: { in: [...ongoingRequestStatuses] },
        id: { in: otherRequests.map((row) => row.id) },
      },
    });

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

  await tx.externalPlacementRequest.update({
    data: { decidedAt: confirmedAt, status: "confirmed" },
    select: { id: true },
    where: { id: request.id, status: "approved", updatedAt: request.updatedAt },
  });

  const student = await tx.user.findUniqueOrThrow({
    where: { id: actorId },
    select: { email: true },
  });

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
  await tx.externalPlacementRequest.update({
    data: { decidedAt: withdrawnAt, status: "withdrawn" },
    select: { id: true },
    where: { id: request.id, status: request.status },
  });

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

  await tx.externalPlacementRequest.delete({
    select: { id: true },
    where: { id: request.id },
  });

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
  const requests = await db.externalPlacementRequest.findMany({
    where: {
      slug: slug ?? { not: "" },
      status: { in: ["submitted", "under_review"] },
      companyReviewStatus: { in: ["approved", "not_required"] },
      company: {
        status: "verified",
        archivedAt: null,
        suspendedAt: null,
        mergedIntoId: null,
      },
      proofOfAcceptanceFile: { scanStatus: "clean" },
      enrollment: {
        status: "enrolled",
        term: {
          status: "active",
          adviserAssignments: { some: { adviserId, status: "active" } },
        },
        program: { status: "active" },
      },
    },
    select: {
      slug: true,
      studentId: true,
      student: { select: { name: true } },
      company: { select: { registeredName: true } },
      enrollment: true,
      positionTitle: true,
      supervisorName: true,
      supervisorContact: true,
      workLocation: true,
      schedule: true,
      proofOfAcceptanceFile: {
        select: {
          uploadedById: true,
          originalFilename: true,
          storageKey: true,
        },
      },
    },
  });

  return requests;
};

const assignedReviews = async (
  db: DatabaseClient,
  adviserId: bigint,
  requests: Awaited<ReturnType<typeof reviewCandidates>>
) => {
  const rows = [];

  const candidates = await Promise.all(
    requests.map(async (row) => ({
      row,
      assigned:
        row.enrollment === null
          ? null
          : await adviserIdForScope(db, row.enrollment),
    }))
  );

  for (const { row, assigned } of candidates) {
    if (
      !row.enrollment ||
      row.enrollment.studentId !== row.studentId ||
      row.proofOfAcceptanceFile.uploadedById !== row.studentId ||
      row.supervisorName === null ||
      row.supervisorName === "" ||
      row.supervisorContact === null ||
      row.supervisorContact === ""
    ) {
      continue;
    }

    if (assigned === null) {
      continue;
    }

    if (Result.isFailure(assigned)) {
      return Result.fail(assigned.failure);
    }

    if (assigned.success === adviserId) {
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

  const row = await tx.externalPlacementRequest.findUnique({
    where: { slug: input.requestSlug },
    select: { studentId: true },
  });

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

  await tx.externalPlacementRequest.update({
    where: {
      id: request.id,
      status: request.status,
      updatedAt: request.updatedAt,
    },
    data: {
      status: "approved",
      reviewedByAdviserId: adviserId,
      decidedAt: new Date(),
    },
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

      const requestRows = await db.externalPlacementRequest.findMany({
        orderBy: { updatedAt: "desc" },
        select: {
          company: { select: { registeredName: true } },
          companyReviewStatus: true,
          positionTitle: true,
          slug: true,
          status: true,
          submittedAt: true,
          updatedAt: true,
        },
        where: { studentId: id },
      });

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

      const row = await db.placement.findFirst({
        orderBy: { confirmedAt: "desc" },
        select: {
          company: { select: { registeredName: true } },
          status: true,
        },
        where: {
          status: { in: [...ongoingPlacementStatuses] },
          studentId: id,
        },
      });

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

      const row = await db.externalPlacementRequest.findFirst({
        orderBy: { updatedAt: "desc" },
        select: {
          company: { select: { registeredName: true } },
          companyReviewStatus: true,
          positionTitle: true,
          slug: true,
          status: true,
        },
        where: {
          status: { in: [...ongoingRequestStatuses] },
          studentId: id,
        },
      });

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

      const row = await db.user.findUnique({
        select: { slug: true },
        where: { id },
      });

      return row === null
        ? Result.succeed<string | null>(null)
        : Result.map(
            decodeRowResult(slugRowSchema, row),
            (decoded) => decoded.slug
          );
    }),

  listVerifiedCompanyCandidates: () =>
    dbResultCall("search_verified_companies", async () => {
      const rows = await db.company.findMany({
        orderBy: { registeredName: "asc" },
        select: {
          address: true,
          contactEmail: true,
          contactPhone: true,
          description: true,
          industry: true,
          registeredName: true,
          slug: true,
          website: true,
        },
        where: activeCompanyWhere,
      });

      return Result.all(rows.map((row) => mapVerifiedCompany(row)));
    }),

  getVerifiedCompanyCandidate: (companySlug: string) =>
    dbResultCall("read_verified_company", async () => {
      const row = await db.company.findFirst({
        select: {
          address: true,
          contactEmail: true,
          contactPhone: true,
          description: true,
          industry: true,
          registeredName: true,
          slug: true,
          website: true,
        },
        where: { ...activeCompanyWhere, slug: companySlug },
      });

      return row === null
        ? Result.succeed<VerifiedCompanyRecord | null>(null)
        : mapVerifiedCompany(row);
    }),

  getProofFileRecord: (fileSlug: string) =>
    dbResultCall("read_uploaded_file", async () => {
      const fileRow = await db.file.findUnique({
        select: {
          mimeType: true,
          originalFilename: true,
          scanStatus: true,
          sizeBytes: true,
          slug: true,
          storageKey: true,
          uploadedById: true,
        },
        where: { slug: fileSlug },
      });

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
          const created = await tx.file.create({
            data: {
              checksumSha256: input.checksumSha256,
              mimeType: input.mimeType,
              originalFilename: input.fileName,
              scanStatus: "pending",
              sizeBytes: BigInt(input.sizeBytes),
              slug: randomUUID(),
              storageKey: input.storageKey,
              uploadedById: actorId,
            },
            select: { scanStatus: true, slug: true },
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

          await tx.externalPlacementRequest.update({
            data: {
              expectedEndDate: dateValue(input.internship.expectedEndDate),
              expectedStartDate: dateValue(input.internship.expectedStartDate),
              positionTitle: input.internship.positionTitle,
              responsibilities: input.internship.responsibilities,
              schedule: input.internship.schedule,
              studentNotes: encodeStudentNotes(metadata, input.notes),
              workArrangement: "onsite",
              workLocation: input.internship.workLocation,
            },
            select: { id: true },
            where: { id: request.id },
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

          await tx.externalPlacementRequest.update({
            data: {
              studentNotes: encodeStudentNotes(metadata, input.notes),
              supervisorContact: input.supervisorContact,
              supervisorName: input.supervisor.supervisorName,
            },
            select: { id: true },
            where: { id: request.id },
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

      const row = await db.externalPlacementRequest.findFirst({
        select: requestSelect,
        where: { slug: requestSlug, studentId: id },
      });

      if (row === null) {
        return Result.succeed<Result.Result.Success<
          ReturnType<typeof mapDetail>
        > | null>(null);
      }

      return mapDetail(row, [], [], [], []);
    }),
});

export const createPrismaExternalRegistrationRepository = () =>
  repositoryOnActiveDatabase(buildPrismaExternalRegistrationRepository);
