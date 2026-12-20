import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type { AuditMetadata } from "@core/modules/audit/audit.public";
import {
  placementConflictError,
  placementNotFoundError,
  placementValidationError,
} from "@core/modules/placements/application/placement-errors";
import type {
  PlacementDatabaseReason,
  PlacementValidationReason,
} from "@core/modules/placements/application/placement-errors";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect } from "effect";

import type {
  CompanyMode,
  EvidenceType,
  ExternalRequestMetadata,
  ExternalRequestStatus,
  FeedbackSection,
  InternshipInput,
  NewCompanyInput,
  SupervisorInput,
} from "../domain/external-registration";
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
} from "../domain/external-registration";
import { asPlacementError } from "./persistence-errors";
import {
  adviserScopeAssignmentSchema,
  cleanupCompanyRowSchema,
  competingApplicationRowSchema,
  convertedApplicationRowSchema,
  convertedOfferRowSchema,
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

const errorCodeOf = (value: unknown): string | null => {
  if (value === null || typeof value !== "object") {
    return null;
  }

  if ("code" in value && typeof value.code === "string") {
    return value.code;
  }

  if ("cause" in value) {
    return errorCodeOf(value.cause);
  }

  return null;
};

const asAppError = (cause: unknown, reason: PlacementDatabaseReason) =>
  errorCodeOf(cause) === "P2002"
    ? conflictError("external_concurrent_confirmation")
    : asPlacementError(cause, reason);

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

const historyMetadataOf = (value: unknown) => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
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
      typeof item === "string" ||
      typeof item === "number" ||
      typeof item === "boolean"
    ) {
      result[key] = item;
    } else if (
      Array.isArray(item) &&
      item.every((entry) => typeof entry === "string")
    ) {
      result[key] = item;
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

const metaString = (value: unknown) =>
  typeof value === "string" ? value : null;

export interface VerifiedCompanyRecord {
  readonly address: string;
  readonly companyId: string;
  readonly contactEmail: string;
  readonly contactPhone: string;
  readonly description: string | null;
  readonly industry: string;
  readonly registeredName: string;
  readonly website: string | null;
}

export interface RequestListRecord {
  readonly companyName: string;
  readonly companyReviewStatus: string | null;
  readonly positionTitle: string;
  readonly slug: string;
  readonly status: ExternalRequestStatus;
  readonly submittedAt: string | null;
  readonly updatedAt: string;
}

export interface OngoingPlacementRecord {
  readonly companyName: string;
  readonly status: string;
}

export interface OngoingRequestRecord {
  readonly companyName: string;
  readonly companyReviewStatus: string | null;
  readonly positionTitle: string;
  readonly slug: string;
  readonly status: ExternalRequestStatus;
}

export interface ProofFileRecord {
  readonly fileName: string;
  readonly mimeType: string;
  readonly scanStatus: string;
  readonly sizeBytes: number;
  readonly slug: string;
  readonly storageKey: string;
  readonly uploadedById: string;
}

export interface ProofVersionRecord {
  readonly evidenceTypeLabel: string;
  readonly fileName: string;
  readonly fileSlug: string;
  readonly mimeType: string;
  readonly scanStatus: string;
  readonly sizeBytes: number;
  readonly versionLabel: string;
}

export interface HistoryRecord {
  readonly action: string;
  readonly createdAt: string;
  readonly key: string;
  readonly metadata: Record<
    string,
    string | number | boolean | string[] | null
  > | null;
  readonly reason: string | null;
}

export interface DetailRecord {
  readonly address: string;
  readonly adviserReviewReason: string | null;
  readonly allowance: string;
  readonly companyCity: string;
  readonly companyContactEmail: string;
  readonly companyContactPhone: string;
  readonly companyDescription: string | null;
  readonly companyIndustry: string;
  readonly companyMode: CompanyMode;
  readonly companyName: string;
  readonly companyReviewStatus: string | null;
  readonly companySlug: string;
  readonly companySource: string;
  readonly companyStatus: string;
  readonly companyWebsite: string | null;
  readonly createdAt: string;
  readonly decidedAt: string | null;
  readonly evidenceType: EvidenceType;
  readonly evidenceTypeLabel: string;
  readonly evidenceVersion: string;
  readonly expectedEndDate: string;
  readonly expectedStartDate: string;
  readonly feedback: readonly {
    readonly message: string;
    readonly sections: readonly FeedbackSection[];
    readonly source: "adviser" | "company";
  }[];
  readonly history: readonly HistoryRecord[];
  readonly institutionId: string | null;
  readonly managerReviewReason: string | null;
  readonly metadata: ExternalRequestMetadata;
  readonly notes: string;
  readonly otherRequests: readonly {
    readonly companyName: string;
    readonly slug: string;
    readonly status: ExternalRequestStatus;
  }[];
  readonly pendingOffers: readonly {
    readonly applicationSlug: string;
    readonly slug: string;
    readonly status: string;
  }[];
  readonly competingApplications: readonly {
    readonly companyName: string;
    readonly positionTitle: string;
    readonly slug: string;
    readonly status: string;
  }[];
  readonly placement: {
    readonly adviserName: string | null;
    readonly confirmedAt: string;
    readonly requiredHoursSnapshot: number;
    readonly slug: string;
    readonly status: string;
  } | null;
  readonly positionTitle: string;
  readonly requiredHoursSnapshot: number | null;
  readonly proofFile: ProofFileRecord | null;
  readonly proofFileId: string | null;
  readonly proofVersions: readonly ProofVersionRecord[];
  readonly representative: {
    readonly email: string;
    readonly fullName: string;
    readonly phoneNumber: string | null;
    readonly position: string | null;
  } | null;
  readonly responsibilities: string;
  readonly schedule: string;
  readonly slug: string;
  readonly status: ExternalRequestStatus;
  readonly submittedAt: string | null;
  readonly supervisorAdditionalContact: string;
  readonly supervisorContact: string;
  readonly supervisorDepartment: string;
  readonly supervisorEmail: string;
  readonly supervisorName: string;
  readonly supervisorPhone: string;
  readonly supervisorPosition: string;
  readonly updatedAt: string;
  readonly workArrangement: string | null;
  readonly workLocation: string;
  readonly addressLine: string;
}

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
}): VerifiedCompanyRecord => {
  const row = decodeRow(verifiedCompanyRowSchema, rowInput);

  return {
    address: row.address,
    companyId: row.slug,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    description: row.description,
    industry: row.industry,
    registeredName: row.registeredName,
    website: row.website,
  };
};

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

const mapDetail = async (
  rowInput: NonNullable<Awaited<ReturnType<typeof loadRequestRow>>>,
  history: readonly HistoryRecord[],
  competingApplications: DetailRecord["competingApplications"],
  pendingOffers: DetailRecord["pendingOffers"],
  otherRequests: DetailRecord["otherRequests"],
  requiredHoursSnapshot: number | null = null,
  proofVersions: readonly ProofVersionRecord[] = []
): Promise<DetailRecord> => {
  const row = decodeRow(externalRequestDetailRowSchema, rowInput);
  const decoded = decodeStudentNotes(row.studentNotes);
  const rep = row.company.companyRepresentatives[0] ?? null;
  const addressParts = insetAddressParts(row.company.address, decoded.metadata);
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
    supervisorAdditionalContact: decoded.metadata.supervisorAdditionalContact,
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
};

const loadRequestRow = async (client: TransactionClient, slug: string) => {
  const row = await client.externalPlacementRequest.findUnique({
    select: requestSelect,
    where: { slug },
  });

  return row === null ? null : decodeRow(externalRequestDetailRowSchema, row);
};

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

const loadOwnedRequestBasicRow = async (
  client: TransactionClient,
  studentId: bigint,
  slug: string
) => {
  const row = await client.externalPlacementRequest.findFirst({
    select: requestBasicSelect,
    where: { slug, studentId },
  });

  return row === null ? null : decodeRow(externalRequestBasicRowSchema, row);
};

const requireEditableRequest = async (
  client: TransactionClient,
  studentId: bigint,
  slug: string
) => {
  const request = await loadOwnedRequestBasicRow(client, studentId, slug);

  if (request === null) {
    throw notFoundError("registration_request");
  }

  if (!isOneOf(editableRequestStatuses, request.status)) {
    throw conflictError("external_request_locked_change");
  }

  return request;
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

const representativeData = (input: NewCompanyInput) => ({
  email: input.representativeEmail,
  fullName: input.representativeFullName,
  isAuthorizedRepresentative: true,
  jobTitle: input.representativePosition,
  phoneNumber:
    input.representativePhone.trim().length > 0
      ? input.representativePhone.trim()
      : null,
  slug: randomUUID(),
  status: "active" as const,
});

const updateRepresentativeFor = async (
  tx: TransactionClient,
  companyId: bigint,
  input: NewCompanyInput
) => {
  const current = await tx.companyRepresentative.findFirst({
    orderBy: { createdAt: "desc" },
    select: { id: true },
    where: { companyId, isAuthorizedRepresentative: true, status: "active" },
  });

  const data = {
    email: input.representativeEmail,
    fullName: input.representativeFullName,
    jobTitle: input.representativePosition,
    phoneNumber:
      input.representativePhone.trim().length > 0
        ? input.representativePhone.trim()
        : null,
  };

  if (current === null) {
    await tx.companyRepresentative.create({
      data: {
        ...representativeData(input),
        companyId,
      },
      select: { id: true },
    });

    return;
  }

  await tx.companyRepresentative.update({
    data,
    select: { id: true },
    where: { id: current.id },
  });
};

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
    return false;
  }

  const decodedCompany = decodeRow(cleanupCompanyRowSchema, company);

  if (
    decodedCompany.source !== "student_submitted" ||
    decodedCompany.status !== "draft" ||
    decodedCompany.submittedById !== input.studentId
  ) {
    return false;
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
    return false;
  }

  await tx.company.delete({ where: { id: companyId } });

  return true;
};

const auditDraft = async (
  tx: TransactionClient,
  input: {
    actorId: bigint;
    action: string;
    reason?: string | null;
    requestSlug: string;
    metadata: AuditMetadata;
  }
) => {
  await appendAuditRow(tx, {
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

  const file = decodeRow(externalProofFileWithIdSchema, fileRow);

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

  return file;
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

  const assignments = (
    await client.adviserAssignment.findMany({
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
          { OR: [{ programId: null }, { programId: input.programId }] },
          { OR: [{ yearLevel: null }, { yearLevel: input.yearLevel }] },
        ],
        status: "active",
        termId: input.termId,
      },
    })
  ).map((row) => decodeRow(adviserScopeAssignmentSchema, row));

  const ordered = [...assignments].sort(
    (left, right) => adviserScopeScore(right) - adviserScopeScore(left)
  );

  return ordered[0]?.adviserId ?? null;
};

export interface CreateDraftRepositoryInput {
  readonly actor: Actor;
  readonly companyMode: CompanyMode;
  readonly companySlug: string | null;
  readonly company: NewCompanyInput | null;
  readonly companyFingerprint: string;
  readonly duplicateConfirmed: boolean;
  readonly duplicateMatches: readonly string[];
  readonly internship: InternshipInput;
  readonly supervisor: SupervisorInput;
  readonly supervisorContact: string;
  readonly evidenceType: EvidenceType;
  readonly evidenceVersion: string;
  readonly metadata: ExternalRequestMetadata;
  readonly notes: string;
  readonly proofFileSlug: string;
}

export interface SaveCompanyRepositoryInput {
  readonly actor: Actor;
  readonly requestSlug: string;
  readonly companyMode: CompanyMode;
  readonly companySlug: string | null;
  readonly company: NewCompanyInput | null;
  readonly companyAction: "create" | "update";
  readonly updateCompanySlug: string | null;
  readonly companyFingerprint: string;
  readonly duplicateConfirmed: boolean;
  readonly duplicateMatches: readonly string[];
  readonly metadata: ExternalRequestMetadata;
  readonly notes: string;
}

export interface SaveInternshipRepositoryInput {
  readonly actor: Actor;
  readonly requestSlug: string;
  readonly internship: InternshipInput;
  readonly metadata: ExternalRequestMetadata;
  readonly notes: string;
}

export interface SaveSupervisorRepositoryInput {
  readonly actor: Actor;
  readonly requestSlug: string;
  readonly supervisor: SupervisorInput;
  readonly supervisorContact: string;
  readonly metadata: ExternalRequestMetadata;
  readonly notes: string;
}

export interface SaveDocumentsRepositoryInput {
  readonly actor: Actor;
  readonly requestSlug: string;
  readonly evidenceType: EvidenceType;
  readonly evidenceVersion: string;
  readonly metadata: ExternalRequestMetadata;
  readonly notes: string;
  readonly proofFileSlug: string | null;
}

export interface SubmitRepositoryInput {
  readonly actor: Actor;
  readonly requestSlug: string;
  readonly metadata: ExternalRequestMetadata;
  readonly notes: string;
}

export interface WithdrawRepositoryInput {
  readonly actor: Actor;
  readonly requestSlug: string;
  readonly reason: string;
}

export interface ConfirmSummaryRecord {
  readonly adviserName: string | null;
  readonly closedApplicationCount: number;
  readonly closedApplicationSlugs: readonly string[];
  readonly closedRequestCount: number;
  readonly closedRequestSlugs: readonly string[];
  readonly companyName: string;
  readonly confirmedAt: string;
  readonly placementSlug: string;
  readonly positionTitle: string;
  readonly requiredHoursSnapshot: number;
  readonly withdrawnOfferCount: number;
  readonly withdrawnOfferSlugs: readonly string[];
}

const buildPrismaExternalRegistrationRepository = (db: Database) => ({
  listRequests: (studentId: string) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "read_external_requests"),
      try: async () => {
        const id = requireBigInt(studentId, "student_record_missing");

        const rows = (
          await db.externalPlacementRequest.findMany({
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
          })
        ).map((row) => decodeRow(externalRequestListRowSchema, row));

        return rows.map(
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
        );
      },
    }),

  findOngoingPlacement: (studentId: string) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "check_placement"),
      try: async () => {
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
          return null;
        }

        const decoded = decodeRow(ongoingPlacementRowSchema, row);

        return {
          companyName: decoded.company.registeredName,
          status: decoded.status,
        } satisfies OngoingPlacementRecord;
      },
    }),

  findOngoingRequest: (studentId: string) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "check_ongoing_registration"),
      try: async () => {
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
          return null;
        }

        const decoded = decodeRow(ongoingExternalRequestRowSchema, row);

        return {
          companyName: decoded.company.registeredName,
          companyReviewStatus: decoded.companyReviewStatus,
          positionTitle: decoded.positionTitle,
          slug: decoded.slug,
          status: decoded.status,
        } satisfies OngoingRequestRecord;
      },
    }),

  studentPublicKey: (studentId: string) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "read_account_key"),
      try: async () => {
        const id = requireBigInt(studentId, "student_record_missing");

        const row = await db.user.findUnique({
          select: { slug: true },
          where: { id },
        });

        return row === null ? null : decodeRow(slugRowSchema, row).slug;
      },
    }),

  listVerifiedCompanyCandidates: () =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "search_verified_companies"),
      try: async () => {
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

        return rows.map((row) => mapVerifiedCompany(row));
      },
    }),

  getVerifiedCompanyCandidate: (companySlug: string) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "read_verified_company"),
      try: async () => {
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

        return row === null ? null : mapVerifiedCompany(row);
      },
    }),

  getProofFileRecord: (fileSlug: string) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "read_uploaded_file"),
      try: async () => {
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
          return null;
        }

        const file = decodeRow(proofFileRowSchema, fileRow);

        return {
          fileName: file.originalFilename,
          mimeType: file.mimeType,
          scanStatus: file.scanStatus,
          sizeBytes: Number(file.sizeBytes),
          slug: file.slug,
          storageKey: file.storageKey,
          uploadedById: String(file.uploadedById),
        } satisfies ProofFileRecord;
      },
    }),

  recordProofFile: (input: {
    actor: Actor;
    checksumSha256: string | null;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
  }) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "record_proof"),
      try: async () => {
        const actorId = requireBigInt(
          input.actor.userId,
          "student_record_missing"
        );

        return await runOnClient(db, async (tx) => {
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

          await appendAuditRow(tx, {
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

          return { documentId: created.slug, scanStatus: created.scanStatus };
        });
      },
    }),

  getDetail: (studentId: string, requestSlug: string) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "read_registration_request"),
      try: async () => {
        const id = requireBigInt(studentId, "student_record_missing");

        const rowInput = await db.externalPlacementRequest.findFirst({
          select: requestSelect,
          where: { slug: requestSlug, studentId: id },
        });

        if (rowInput === null) {
          return null;
        }

        const row = decodeRow(externalRequestDetailRowSchema, rowInput);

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

        const history: HistoryRecord[] = historyRows.map(
          (entryInput, index) => {
            const entry = decodeRow(externalHistoryAuditRowSchema, entryInput);

            return {
              action: entry.action,
              createdAt: entry.createdAt.toISOString(),
              key: `${entry.action}:${entry.createdAt.toISOString()}:${index}`,
              metadata: historyMetadataOf(entry.newValues),
              reason: entry.reason,
            };
          }
        );

        const currentProofSlug = row.proofOfAcceptanceFile?.slug ?? null;

        const versionEntries = new Map<
          string,
          { evidenceType: string; versionLabel: string }
        >();

        for (const entry of history) {
          if (
            entry.action !== "external.proof.replace" ||
            entry.metadata === null
          ) {
            continue;
          }

          const previousSlug = metaString(entry.metadata.previousFileSlug);
          const newSlug = metaString(entry.metadata.newFileSlug);

          const previousVersion = metaString(
            entry.metadata.previousEvidenceVersion
          );

          const previousType = metaString(entry.metadata.previousEvidenceType);
          const newVersion = metaString(entry.metadata.evidenceVersion);
          const newType = metaString(entry.metadata.evidenceType);

          if (
            previousSlug !== null &&
            previousSlug !== "none" &&
            previousSlug !== currentProofSlug &&
            !versionEntries.has(previousSlug)
          ) {
            versionEntries.set(previousSlug, {
              evidenceType: previousType ?? "other",
              versionLabel:
                previousVersion !== null && previousVersion !== "none"
                  ? previousVersion
                  : "Earlier version",
            });
          }

          if (
            newSlug !== null &&
            newSlug !== "none" &&
            newSlug !== currentProofSlug &&
            !versionEntries.has(newSlug)
          ) {
            versionEntries.set(newSlug, {
              evidenceType: newType ?? "other",
              versionLabel: newVersion ?? "Earlier version",
            });
          }
        }

        const versionSlugs = [...versionEntries.keys()];

        const versionFiles =
          versionSlugs.length === 0
            ? []
            : await db.file.findMany({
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
                  uploadedById: id,
                },
              });

        const versionFileBySlug = new Map(
          versionFiles
            .map((file) => decodeRow(proofVersionFileRowSchema, file))
            .map((file) => [file.slug, file])
        );

        const proofVersions: ProofVersionRecord[] = versionSlugs.flatMap(
          (fileSlug) => {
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
          }
        );

        const detail = await mapDetail(
          row,
          history,
          applicationRows.map((application) => {
            const decoded = decodeRow(
              competingApplicationRowSchema,
              application
            );

            return {
              companyName: decoded.posting.company.registeredName,
              positionTitle: decoded.posting.positionTitle,
              slug: decoded.slug,
              status: decoded.status,
            };
          }),
          offerRows.map((offer) => {
            const decoded = decodeRow(pendingOfferRowSchema, offer);

            return {
              applicationSlug: decoded.application.slug,
              slug: decoded.slug,
              status: decoded.status,
            };
          }),
          otherRequestRows.map((otherInput) => {
            const other = decodeRow(externalOtherRequestRowSchema, otherInput);

            return {
              companyName: other.company.registeredName,
              slug: other.slug,
              status: other.status,
            };
          }),
          activeEnrollment === null
            ? null
            : decodeRow(enrollmentHoursRowSchema, activeEnrollment).program
                .requiredHoursDefault,
          proofVersions
        );

        const institutionId =
          userRow === null
            ? null
            : decodeRow(userInstitutionRowSchema, userRow).institutionId;

        return {
          ...detail,
          institutionId: institutionId === null ? null : String(institutionId),
        };
      },
    }),

  getProofDownload: (
    studentId: string,
    requestSlug: string,
    fileSlug: string | null = null
  ) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "read_proof_file"),
      try: async () => {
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
          return null;
        }

        const row = decodeRow(externalPlacementRequestProofRowSchema, rowInput);

        const recordOf = (fileInput: {
          mimeType: string;
          originalFilename: string;
          scanStatus: string;
          sizeBytes: bigint;
          slug: string;
          storageKey: string;
          uploadedById: bigint;
        }): ProofFileRecord => {
          const file = decodeRow(proofDownloadFileRowSchema, fileInput);

          return {
            fileName: file.originalFilename,
            mimeType: file.mimeType,
            scanStatus: file.scanStatus,
            sizeBytes: Number(file.sizeBytes),
            slug: file.slug,
            storageKey: file.storageKey,
            uploadedById: String(file.uploadedById),
          };
        };

        if (fileSlug === null || fileSlug.length === 0) {
          return row.proofOfAcceptanceFile === null
            ? null
            : recordOf(row.proofOfAcceptanceFile);
        }

        const auditRows = await db.auditLog.findMany({
          select: { newValues: true },
          where: {
            action: "external.proof.replace",
            entitySlug: requestSlug,
            entityType: "external_placement_request",
          },
        });

        const allowedSlugs = new Set<string>();

        if (row.proofOfAcceptanceFile !== null) {
          allowedSlugs.add(row.proofOfAcceptanceFile.slug);
        }

        for (const entryInput of auditRows) {
          const entry = decodeRow(proofHistoryAuditRowSchema, entryInput);
          const metadata = historyMetadataOf(entry.newValues);

          if (metadata === null) {
            continue;
          }

          for (const key of ["newFileSlug", "previousFileSlug"]) {
            const value = metadata[key];

            if (typeof value === "string" && value !== "none") {
              allowedSlugs.add(value);
            }
          }
        }

        if (!allowedSlugs.has(fileSlug)) {
          return null;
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
          return null;
        }

        const file = decodeRow(proofDownloadFileRowSchema, fileRow);

        if (
          file.uploadedById !== id ||
          !allowedProofMimeTypes.has(file.mimeType)
        ) {
          return null;
        }

        return recordOf(file);
      },
    }),

  createDraft: (input: CreateDraftRepositoryInput) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "save_draft"),
      try: async () => {
        const actorId = requireBigInt(
          input.actor.userId,
          "student_record_missing"
        );

        return await runOnClient(db, async (tx) => {
          const ongoingPlacement = await tx.placement.findFirst({
            select: { id: true },
            where: {
              status: { in: [...ongoingPlacementStatuses] },
              studentId: actorId,
            },
          });

          if (ongoingPlacement !== null) {
            throw conflictError(
              "external_ongoing_placement_blocks_registration"
            );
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

          if (
            user === null ||
            user.role !== "student" ||
            user.institutionId === null
          ) {
            throw validationError("external_student_school_record_internship");
          }

          const proofFile = await requireProofFile(tx, {
            fileSlug: input.proofFileSlug,
            studentId: actorId,
          });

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

            await tx.companyRepresentative.create({
              data: {
                ...representativeData(input.company),
                companyId: created.id,
              },
              select: { id: true },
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
            supervisorAdditionalContact:
              input.supervisor.supervisorAdditionalContact,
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

          await auditDraft(tx, {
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

          return { requestSlug: created.slug };
        });
      },
    }),

  saveCompanyStep: (input: SaveCompanyRepositoryInput) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "save_company_details"),
      try: async () => {
        const actorId = requireBigInt(
          input.actor.userId,
          "student_record_missing"
        );

        return await runOnClient(db, async (tx) => {
          const request = await requireEditableRequest(
            tx,
            actorId,
            input.requestSlug
          );

          const oldCompanyId = request.companyId;
          let companyId: bigint;
          let companyName: string;
          let companyReviewStatus: "not_required" | null = null;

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

            companyId = company.id;
            companyName = company.registeredName;
            companyReviewStatus = "not_required";
          } else {
            if (input.company === null) {
              throw validationError("external_company_details_required");
            }

            if (
              input.companyAction === "update" &&
              input.updateCompanySlug !== null
            ) {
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

              await updateRepresentativeFor(tx, updated.id, input.company);
              companyId = updated.id;
              companyName = updated.registeredName;
            } else {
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

              await tx.companyRepresentative.create({
                data: {
                  ...representativeData(input.company),
                  companyId: created.id,
                },
                select: { id: true },
              });
              companyId = created.id;
              companyName = created.registeredName;
            }
          }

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
              companyId,
              companyReviewStatus,
              studentNotes: encodeStudentNotes(metadata, input.notes),
            },
            select: { id: true },
            where: { id: request.id },
          });

          const deletedOld =
            oldCompanyId === companyId
              ? false
              : await cleanupDraftCompanyIfOrphan(tx, {
                  companyId: oldCompanyId,
                  studentId: actorId,
                });

          await auditDraft(tx, {
            action: "external.company.save",
            actorId,
            metadata: {
              companyMode: input.companyMode,
              companyName,
              companyReviewStatus: companyReviewStatus ?? "none",
              duplicateConfirmed: input.duplicateConfirmed,
              duplicateMatches: [...input.duplicateMatches],
              oldDraftCompanyDeleted: deletedOld,
            },
            requestSlug: request.slug,
          });

          return { requestSlug: request.slug };
        });
      },
    }),

  saveInternshipStep: (input: SaveInternshipRepositoryInput) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "save_internship_details"),
      try: async () => {
        const actorId = requireBigInt(
          input.actor.userId,
          "student_record_missing"
        );

        return await runOnClient(db, async (tx) => {
          const request = await requireEditableRequest(
            tx,
            actorId,
            input.requestSlug
          );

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

          await auditDraft(tx, {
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

          return { requestSlug: request.slug };
        });
      },
    }),

  saveSupervisorStep: (input: SaveSupervisorRepositoryInput) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "save_supervisor_details"),
      try: async () => {
        const actorId = requireBigInt(
          input.actor.userId,
          "student_record_missing"
        );

        return await runOnClient(db, async (tx) => {
          const request = await requireEditableRequest(
            tx,
            actorId,
            input.requestSlug
          );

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

          await auditDraft(tx, {
            action: "external.supervisor.save",
            actorId,
            metadata: {
              supervisorName: input.supervisor.supervisorName,
              supervisorPosition: input.supervisor.supervisorPosition,
            },
            requestSlug: request.slug,
          });

          return { requestSlug: request.slug };
        });
      },
    }),

  saveDocumentsStep: (input: SaveDocumentsRepositoryInput) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "save_acceptance_evidence"),
      try: async () => {
        const actorId = requireBigInt(
          input.actor.userId,
          "student_record_missing"
        );

        return await runOnClient(db, async (tx) => {
          const request = await requireEditableRequest(
            tx,
            actorId,
            input.requestSlug
          );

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
            const proofFile = await requireProofFile(tx, {
              fileSlug: input.proofFileSlug,
              studentId: actorId,
            });

            nextFileId = proofFile.id;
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
            await auditDraft(tx, {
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

          await auditDraft(tx, {
            action: "external.documents.save",
            actorId,
            metadata: {
              evidenceType: input.evidenceType,
              evidenceVersion: input.evidenceVersion,
              fileSlug: previousFileSlug ?? "none",
            },
            requestSlug: request.slug,
          });

          return { requestSlug: request.slug };
        });
      },
    }),

  submitRequest: (input: SubmitRepositoryInput) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "submit_registration"),
      try: async () => {
        const actorId = requireBigInt(
          input.actor.userId,
          "student_record_missing"
        );

        return await runOnClient(db, async (tx) => {
          const request = await requireEditableRequest(
            tx,
            actorId,
            input.requestSlug
          );

          const proofFile = await requireProofFile(tx, {
            fileSlug: request.proofOfAcceptanceFile?.slug ?? "",
            studentId: actorId,
          });

          const ongoingPlacement = await tx.placement.findFirst({
            select: { id: true },
            where: {
              status: { in: [...ongoingPlacementStatuses] },
              studentId: actorId,
            },
          });

          if (ongoingPlacement !== null) {
            throw conflictError(
              "external_ongoing_placement_blocks_registration"
            );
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

          let companyReviewStatus: "approved" | "not_required" | "pending";
          let nextCompanyStatus: "pending_verification" | null = null;
          let nextReviewedByManagerId: bigint | null = null;
          let nextManagerReviewReason: string | null = null;

          if (metadata.companyMode === "verified") {
            const fresh = await tx.company.findFirst({
              select: { id: true, status: true },
              where: { ...activeCompanyWhere, id: company.id },
            });

            if (fresh === null) {
              throw conflictError("external_company_unavailable");
            }

            companyReviewStatus = "not_required";
          } else {
            const unchangedApproved =
              company.status === "verified" &&
              request.status === "needs_revision" &&
              metadata.submittedCompanyFingerprint.length > 0 &&
              metadata.submittedCompanyFingerprint ===
                metadata.companyFingerprint &&
              (request.companyReviewStatus === "approved" ||
                request.companyReviewStatus === "not_required");

            if (unchangedApproved) {
              companyReviewStatus =
                request.companyReviewStatus === "not_required"
                  ? "not_required"
                  : "approved";
              nextReviewedByManagerId = request.reviewedByManagerId;
              nextManagerReviewReason = request.managerReviewReason;
            } else {
              companyReviewStatus = "pending";
              nextCompanyStatus = "pending_verification";
            }
          }

          if (nextCompanyStatus !== null) {
            await tx.company.update({
              data: { status: "pending_verification" },
              select: { id: true },
              where: { id: company.id },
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
              companyReviewStatus,
              decidedAt: null,
              managerReviewReason: nextManagerReviewReason,
              reviewedByAdviserId: null,
              reviewedByManagerId: nextReviewedByManagerId,
              status: "submitted",
              studentNotes: encodeStudentNotes(nextMetadata, input.notes),
              submittedAt,
            },
            select: { id: true },
            where: { id: request.id },
          });

          await auditDraft(tx, {
            action: "external.submit",
            actorId,
            metadata: {
              companyMode: metadata.companyMode,
              companyName: company.registeredName,
              companyReviewStatus,
              evidenceType: metadata.evidenceType,
              evidenceVersion: metadata.evidenceVersion,
              newCompanyReviewStatus: companyReviewStatus,
              previousAdviserReason: request.adviserReviewReason ?? "none",
              previousCompanyReviewStatus:
                request.companyReviewStatus ?? "none",
              previousManagerReason: request.managerReviewReason ?? "none",
              previousStatus: request.status,
              proofFileSlug: proofFile.slug,
              resubmission: request.status === "needs_revision",
              submittedAt: submittedAt.toISOString(),
            },
            requestSlug: request.slug,
          });

          return {
            companyName: company.registeredName,
            positionTitle: request.positionTitle,
            requestSlug: request.slug,
            submittedAt: submittedAt.toISOString(),
          };
        });
      },
    }),

  withdrawRequest: (input: WithdrawRepositoryInput) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "withdraw_request"),
      try: async () => {
        const actorId = requireBigInt(
          input.actor.userId,
          "student_record_missing"
        );

        return await runOnClient(db, async (tx) => {
          const request = await loadOwnedRequestBasicRow(
            tx,
            actorId,
            input.requestSlug
          );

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
            where: { id: request.id },
          });

          await auditDraft(tx, {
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

          return {
            companyName: request.company.registeredName,
            positionTitle: request.positionTitle,
            previousStatus: request.status,
          };
        });
      },
    }),

  confirmPlacement: (input: { actor: Actor; requestSlug: string }) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "confirm_external_placement"),
      try: async () => {
        const actorId = requireBigInt(
          input.actor.userId,
          "student_record_missing"
        );

        return await runOnClient(db, async (tx) => {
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

          const user = decodeRow(simpleRoleStatusRowSchema, userRow);

          if (
            user.role !== "student" ||
            user.status !== "active" ||
            user.banned ||
            user.archivedAt !== null
          ) {
            throw conflictError("external_account_inactive_confirmation");
          }

          const request = await loadOwnedRequestBasicRow(
            tx,
            actorId,
            input.requestSlug
          );

          if (request === null) {
            throw notFoundError("registration_request");
          }

          if (request.status !== "approved") {
            throw conflictError(
              request.status === "confirmed"
                ? "external_request_already_confirmed"
                : "external_request_not_awaiting_confirmation"
            );
          }

          const companyReviewOk =
            request.companyReviewStatus === "approved" ||
            request.companyReviewStatus === "not_required";

          if (
            !companyReviewOk ||
            request.company.status !== "verified" ||
            request.company.suspendedAt !== null ||
            request.company.archivedAt !== null ||
            request.company.mergedIntoId !== null
          ) {
            throw conflictError("external_company_verification_invalid");
          }

          if (
            request.proofOfAcceptanceFile === null ||
            request.proofOfAcceptanceFile.scanStatus === "infected"
          ) {
            throw conflictError("external_proof_no_longer_valid");
          }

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
              status: "enrolled",
              studentId: actorId,
              term: { status: "active" },
            },
          });

          if (enrollment === null) {
            throw conflictError("external_not_enrolled_active_term");
          }

          const decodedEnrollment = decodeRow(
            externalEnrollmentRowSchema,
            enrollment
          );

          if (decodedEnrollment.program.status !== "active") {
            throw conflictError("external_program_inactive_confirmation");
          }

          const adviserId = await adviserIdForScope(tx, {
            programId: enrollment.programId,
            sectionId: enrollment.sectionId,
            termId: enrollment.termId,
            yearLevel: enrollment.yearLevel,
          });

          const adviserRow =
            adviserId === null
              ? null
              : await tx.user.findUnique({
                  select: { name: true },
                  where: { id: adviserId },
                });

          const adviser =
            adviserRow === null
              ? null
              : decodeRow(externalAdviserRowSchema, adviserRow);

          const confirmedAt = new Date();

          const placementRow = await tx.placement.create({
            data: {
              adviserId,
              companyId: request.company.id,
              confirmedAt,
              enrollmentId: decodedEnrollment.id,
              externalRequestId: request.id,
              positionTitle: request.positionTitle,
              programId: decodedEnrollment.programId,
              requiredHoursSnapshot:
                decodedEnrollment.program.requiredHoursDefault,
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
            select: { slug: true },
          });

          const placement = decodeRow(slugRowSchema, placementRow);

          const competingApplications = (
            await tx.application.findMany({
              orderBy: { appliedAt: "desc" },
              select: { id: true, slug: true, status: true },
              where: {
                status: { in: [...competingApplicationStatuses] },
                studentId: actorId,
              },
            })
          ).map((row) => decodeRow(convertedApplicationRowSchema, row));

          if (competingApplications.length > 0) {
            await tx.application.updateMany({
              data: { decidedAt: confirmedAt, status: "closed" },
              where: { id: { in: competingApplications.map((row) => row.id) } },
            });

            for (const application of competingApplications) {
              await appendAuditRow(tx, {
                action: "external.confirm.application_closed",
                actorId: String(actorId),
                actorRole: "student",
                metadata: {
                  previousStatus: application.status,
                  requestSlug: request.slug,
                },
                outcome: "done",
                reason: "External placement confirmed.",
                targetId: application.slug,
                targetType: "application",
              });
            }
          }

          const pendingOffers = (
            await tx.offer.findMany({
              orderBy: { createdAt: "desc" },
              select: {
                application: { select: { slug: true } },
                id: true,
                slug: true,
                status: true,
              },
              where: {
                application: { studentId: actorId },
                status: "pending",
              },
            })
          ).map((row) => decodeRow(convertedOfferRowSchema, row));

          if (pendingOffers.length > 0) {
            await tx.offer.updateMany({
              data: { respondedAt: confirmedAt, status: "withdrawn" },
              where: { id: { in: pendingOffers.map((row) => row.id) } },
            });

            for (const offer of pendingOffers) {
              await appendAuditRow(tx, {
                action: "external.confirm.offer_withdrawn",
                actorId: String(actorId),
                actorRole: "student",
                metadata: {
                  applicationSlug: offer.application.slug,
                  previousStatus: offer.status,
                  requestSlug: request.slug,
                },
                outcome: "done",
                reason: "External placement confirmed.",
                targetId: offer.slug,
                targetType: "offer",
              });
            }
          }

          const otherRequests = (
            await tx.externalPlacementRequest.findMany({
              orderBy: { updatedAt: "desc" },
              select: { id: true, slug: true, status: true },
              where: {
                id: { not: request.id },
                status: { in: [...ongoingRequestStatuses] },
                studentId: actorId,
              },
            })
          ).map((row) => decodeRow(convertedRequestRowSchema, row));

          if (otherRequests.length > 0) {
            await tx.externalPlacementRequest.updateMany({
              data: { decidedAt: confirmedAt, status: "withdrawn" },
              where: { id: { in: otherRequests.map((row) => row.id) } },
            });

            for (const other of otherRequests) {
              await appendAuditRow(tx, {
                action: "external.confirm.request_withdrawn",
                actorId: String(actorId),
                actorRole: "student",
                metadata: {
                  previousStatus: other.status,
                  requestSlug: request.slug,
                },
                outcome: "done",
                reason: "Another external placement was confirmed.",
                targetId: other.slug,
                targetType: "external_placement_request",
              });
            }
          }

          await tx.externalPlacementRequest.update({
            data: { decidedAt: confirmedAt, status: "confirmed" },
            select: { id: true },
            where: { id: request.id },
          });

          await auditDraft(tx, {
            action: "external.confirm",
            actorId,
            metadata: {
              adviserName: adviser?.name ?? "Not assigned",
              closedApplicationCount: competingApplications.length,
              closedApplicationSlugs: competingApplications.map(
                (row) => row.slug
              ),
              closedRequestCount: otherRequests.length,
              closedRequestSlugs: otherRequests.map((row) => row.slug),
              companyName: request.company.registeredName,
              companySlug: request.company.slug,
              confirmedAt: confirmedAt.toISOString(),
              placementSlug: placement.slug,
              positionTitle: request.positionTitle,
              requiredHoursSnapshot:
                decodedEnrollment.program.requiredHoursDefault,
              withdrawnOfferCount: pendingOffers.length,
              withdrawnOfferSlugs: pendingOffers.map((row) => row.slug),
            },
            requestSlug: request.slug,
          });

          return {
            adviserName: adviser?.name ?? null,
            closedApplicationCount: competingApplications.length,
            closedApplicationSlugs: competingApplications.map(
              (row) => row.slug
            ),
            closedRequestCount: otherRequests.length,
            closedRequestSlugs: otherRequests.map((row) => row.slug),
            companyName: request.company.registeredName,
            confirmedAt: confirmedAt.toISOString(),
            placementSlug: placement.slug,
            positionTitle: request.positionTitle,
            requiredHoursSnapshot:
              decodedEnrollment.program.requiredHoursDefault,
            withdrawnOfferCount: pendingOffers.length,
            withdrawnOfferSlugs: pendingOffers.map((row) => row.slug),
          } satisfies ConfirmSummaryRecord;
        });
      },
    }),

  discardDraft: (input: { actor: Actor; requestSlug: string }) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "discard_draft"),
      try: async () => {
        const actorId = requireBigInt(
          input.actor.userId,
          "student_record_missing"
        );

        return await runOnClient(db, async (tx) => {
          const request = await loadOwnedRequestBasicRow(
            tx,
            actorId,
            input.requestSlug
          );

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

          const companyDeleted = await cleanupDraftCompanyIfOrphan(tx, {
            companyId: request.company.id,
            studentId: actorId,
          });

          await appendAuditRow(tx, {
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

          return {
            companyName: request.company.registeredName,
            positionTitle: request.positionTitle,
          };
        });
      },
    }),

  getEditRecord: (studentId: string, requestSlug: string) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "read_registration_request"),
      try: async () => {
        const id = requireBigInt(studentId, "student_record_missing");

        const row = await db.externalPlacementRequest.findFirst({
          select: requestSelect,
          where: { slug: requestSlug, studentId: id },
        });

        if (row === null) {
          return null;
        }

        return await mapDetail(row, [], [], [], []);
      },
    }),
});

export const createPrismaExternalRegistrationRepository = () =>
  repositoryOnActiveDatabase(buildPrismaExternalRegistrationRepository);
