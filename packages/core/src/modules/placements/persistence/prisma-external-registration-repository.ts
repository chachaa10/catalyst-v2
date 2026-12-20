import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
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
import type {
  CompanyMode,
  EvidenceType,
  ExternalRequestMetadata,
  ExternalRequestStatus,
  FeedbackSection,
  InternshipInput,
  NewCompanyInput,
  SupervisorInput,
} from "@core/modules/placements/domain/external-registration";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Predicate } from "effect";

import { asPlacementError } from "./persistence-errors";

type TransactionClient = DatabaseClient;

const runOnClient = async <A>(
  client: DatabaseClient,
  run: (tx: DatabaseClient) => Promise<A>
) => await run(client);

const conflictError = placementConflictError;
const notFoundError = placementNotFoundError;
const validationError = placementValidationError;

const errorCodeOf = (cause: unknown) => {
  if (!Predicate.isObject(cause)) {
    return null;
  }

  if ("code" in cause && Predicate.isString(cause["code"])) {
    return cause["code"];
  }

  if ("cause" in cause) {
    return errorCodeOf(cause["cause"]);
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

const historyMetadataOf = (value: Prisma.JsonValue) => {
  if (!Predicate.isObject(value)) {
    return null;
  }

  const metadata: Record<string, string | number | boolean | string[] | null> =
    {};

  for (const [key, item] of Object.entries(value)) {
    if (key === "outcome") {
      continue;
    }

    if (item === null) {
      metadata[key] = null;
      continue;
    }

    if (
      Predicate.isString(item) ||
      Predicate.isNumber(item) ||
      Predicate.isBoolean(item)
    ) {
      metadata[key] = item;
      continue;
    }

    if (Array.isArray(item)) {
      const strings = item.filter(Predicate.isString);

      if (strings.length === item.length) {
        metadata[key] = strings;
      }
    }
  }

  return Object.keys(metadata).length === 0 ? null : metadata;
};

const metaString = (
  value: string | number | boolean | string[] | null | undefined
) => (Predicate.isString(value) ? value : null);

const proofRecordOf = (file: {
  mimeType: string;
  originalFilename: string;
  scanStatus: string;
  sizeBytes: bigint;
  slug: string;
  storageKey: string;
  uploadedById: bigint;
}) => ({
  fileName: file.originalFilename,
  mimeType: file.mimeType,
  scanStatus: file.scanStatus,
  sizeBytes: Number(file.sizeBytes),
  slug: file.slug,
  storageKey: file.storageKey,
  uploadedById: String(file.uploadedById),
});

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

const mapVerifiedCompany = (row: {
  address: string;
  contactEmail: string;
  contactPhone: string;
  description: string | null;
  industry: string;
  registeredName: string;
  slug: string;
  website: string | null;
}) => ({
  address: row.address,
  companyId: row.slug,
  contactEmail: row.contactEmail,
  contactPhone: row.contactPhone,
  description: row.description,
  industry: row.industry,
  registeredName: row.registeredName,
  website: row.website,
});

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
  row: NonNullable<Awaited<ReturnType<typeof loadRequestRow>>>,
  history: readonly HistoryRecord[],
  competingApplications: DetailRecord["competingApplications"],
  pendingOffers: DetailRecord["pendingOffers"],
  otherRequests: DetailRecord["otherRequests"],
  requiredHoursSnapshot: number | null = null,
  proofVersions: readonly ProofVersionRecord[] = []
) => {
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

const loadRequestRow = async (client: TransactionClient, slug: string) =>
  await client.externalPlacementRequest.findUnique({
    select: requestSelect,
    where: { slug },
  });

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
) =>
  await client.externalPlacementRequest.findFirst({
    select: requestBasicSelect,
    where: { slug, studentId },
  });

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

  if (
    company === null ||
    company.source !== "student_submitted" ||
    company.status !== "draft" ||
    company.submittedById !== input.studentId
  ) {
    return false;
  }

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
    tx.externalPlacementRequest.count({ where: { companyId: company.id } }),
    tx.placement.count({ where: { companyId: company.id } }),
    tx.posting.count({ where: { companyId: company.id } }),
    tx.companyDocument.count({ where: { companyId: company.id } }),
    tx.companyVerificationReview.count({ where: { companyId: company.id } }),
    tx.employerClaim.count({ where: { companyId: company.id } }),
    tx.companyChangeRequest.count({ where: { companyId: company.id } }),
    tx.companyComplaint.count({ where: { companyId: company.id } }),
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

  await tx.company.delete({ where: { id: company.id } });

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
  const file = await client.file.findUnique({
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

  if (file === null) {
    throw validationError("external_proof_required");
  }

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

  const assignments = await client.adviserAssignment.findMany({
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
  });

  const ordered = assignments.toSorted(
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

type EditableRequest = Awaited<ReturnType<typeof requireEditableRequest>>;

type BasicRequest = NonNullable<
  Awaited<ReturnType<typeof loadOwnedRequestBasicRow>>
>;

interface SaveCompanyTarget {
  readonly companyId: bigint;
  readonly companyName: string;
  readonly companyReviewStatus: "not_required" | null;
}

interface SubmitCompanyReview {
  readonly companyReviewStatus: "approved" | "not_required" | "pending";
  readonly nextManagerReviewReason: string | null;
  readonly nextReviewedByManagerId: bigint | null;
}

const isUsableProofVersionSlug = (
  slug: string | null,
  currentProofSlug: string | null
): slug is string =>
  slug !== null && slug !== "none" && slug !== currentProofSlug;

const proofVersionLabelFor = (value: string | null) =>
  value !== null && value !== "none" ? value : "Earlier version";

const proofEvidenceTypeFor = (value: string | null) =>
  isOneOf(evidenceTypes, value) ? value : ("other" satisfies EvidenceType);

const proofVersionEntriesFor = (
  history: readonly HistoryRecord[],
  currentProofSlug: string | null
) => {
  const versionEntries = new Map<
    string,
    { evidenceType: EvidenceType; versionLabel: string }
  >();

  for (const entry of history) {
    if (entry.action !== "external.proof.replace" || entry.metadata === null) {
      continue;
    }

    const { metadata } = entry;
    const previousSlug = metaString(metadata["previousFileSlug"]);
    const newSlug = metaString(metadata["newFileSlug"]);

    if (
      isUsableProofVersionSlug(previousSlug, currentProofSlug) &&
      !versionEntries.has(previousSlug)
    ) {
      versionEntries.set(previousSlug, {
        evidenceType: proofEvidenceTypeFor(
          metaString(metadata["previousEvidenceType"])
        ),
        versionLabel: proofVersionLabelFor(
          metaString(metadata["previousEvidenceVersion"])
        ),
      });
    }

    if (
      isUsableProofVersionSlug(newSlug, currentProofSlug) &&
      !versionEntries.has(newSlug)
    ) {
      versionEntries.set(newSlug, {
        evidenceType: proofEvidenceTypeFor(
          metaString(metadata["evidenceType"])
        ),
        versionLabel:
          metaString(metadata["evidenceVersion"]) ?? "Earlier version",
      });
    }
  }

  return versionEntries;
};

const proofVersionsForDetail = async (
  db: Database,
  studentId: bigint,
  versionEntries: Map<
    string,
    { evidenceType: EvidenceType; versionLabel: string }
  >
) => {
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
            uploadedById: studentId,
          },
        });

  const versionFileBySlug = new Map(
    versionFiles.map((file) => [file.slug, file])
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
          evidenceTypeLabel:
            evidenceTypeLabels[version.evidenceType] ??
            evidenceTypeLabels.other,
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

  return proofVersions;
};

const allowedProofSlugsFor = (
  currentFileSlug: string | null,
  auditRows: readonly { newValues: Prisma.JsonValue }[]
) => {
  const allowedSlugs = new Set<string>();

  if (currentFileSlug !== null) {
    allowedSlugs.add(currentFileSlug);
  }

  for (const entry of auditRows) {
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

const proofDownloadFileFor = async (
  db: Database,
  studentId: bigint,
  fileSlug: string,
  allowedSlugs: ReadonlySet<string>
) => {
  if (!allowedSlugs.has(fileSlug)) {
    return null;
  }

  const file = await db.file.findUnique({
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

  if (
    file === null ||
    file.uploadedById !== studentId ||
    !allowedProofMimeTypes.has(file.mimeType)
  ) {
    return null;
  }

  return proofRecordOf(file);
};

const createSubmittedCompany = async (
  tx: TransactionClient,
  actorId: bigint,
  institutionId: bigint,
  company: NewCompanyInput
) => {
  const created = await tx.company.create({
    data: {
      ...verifiedCompanyData(company),
      institutionId,
      slug: randomUUID(),
      source: "student_submitted",
      status: "draft",
      submittedById: actorId,
    },
    select: { id: true, registeredName: true, status: true },
  });

  await tx.companyRepresentative.create({
    data: {
      ...representativeData(company),
      companyId: created.id,
    },
    select: { id: true },
  });

  return created;
};

const ensureDraftEligibility = async (
  tx: TransactionClient,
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

  return { enrollment, institutionId: user.institutionId, proofFile };
};

const resolveDraftCompany = async (
  tx: TransactionClient,
  actorId: bigint,
  institutionId: bigint,
  input: CreateDraftRepositoryInput
) => {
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

    return {
      companyId: company.id,
      companyName: company.registeredName,
      companyStatus: company.status,
    };
  }

  if (input.company === null) {
    throw validationError("external_company_details_required");
  }

  const created = await createSubmittedCompany(
    tx,
    actorId,
    institutionId,
    input.company
  );

  return {
    companyId: created.id,
    companyName: created.registeredName,
    companyStatus: created.status,
  };
};

const createDraftOnClient = async (
  tx: TransactionClient,
  actorId: bigint,
  input: CreateDraftRepositoryInput
) => {
  const { enrollment, institutionId, proofFile } = await ensureDraftEligibility(
    tx,
    actorId,
    input
  );

  const company = await resolveDraftCompany(tx, actorId, institutionId, input);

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
      companyId: company.companyId,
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
      companyName: company.companyName,
      companyStatus: company.companyStatus,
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
};

const verifiedSaveCompanyTarget = async (
  tx: TransactionClient,
  input: SaveCompanyRepositoryInput
) => {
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
  } satisfies SaveCompanyTarget;
};

const updateDraftCompanyTarget = async (
  tx: TransactionClient,
  actorId: bigint,
  requestCompanyId: bigint,
  updateCompanySlug: string,
  company: NewCompanyInput
) => {
  const current = await tx.company.findFirst({
    select: {
      id: true,
      source: true,
      status: true,
      submittedById: true,
    },
    where: { slug: updateCompanySlug },
  });

  if (
    current === null ||
    current.id !== requestCompanyId ||
    current.source !== "student_submitted" ||
    current.status === "verified" ||
    current.submittedById !== actorId
  ) {
    throw conflictError("external_company_edit_locked");
  }

  const updated = await tx.company.update({
    data: verifiedCompanyData(company),
    select: { id: true, registeredName: true },
    where: { id: current.id },
  });

  await updateRepresentativeFor(tx, updated.id, company);

  return updated;
};

const newSaveCompanyTarget = async (
  tx: TransactionClient,
  actorId: bigint,
  requestCompanyId: bigint,
  input: SaveCompanyRepositoryInput
) => {
  if (input.company === null) {
    throw validationError("external_company_details_required");
  }

  if (input.companyAction === "update" && input.updateCompanySlug !== null) {
    const updated = await updateDraftCompanyTarget(
      tx,
      actorId,
      requestCompanyId,
      input.updateCompanySlug,
      input.company
    );

    return {
      companyId: updated.id,
      companyName: updated.registeredName,
      companyReviewStatus: null,
    };
  }

  const user = await tx.user.findUnique({
    select: { institutionId: true },
    where: { id: actorId },
  });

  if (user === null || user.institutionId === null) {
    throw validationError("external_student_school_record_company");
  }

  const created = await createSubmittedCompany(
    tx,
    actorId,
    user.institutionId,
    input.company
  );

  return {
    companyId: created.id,
    companyName: created.registeredName,
    companyReviewStatus: null,
  };
};

const resolveSaveCompanyTarget = async (
  tx: TransactionClient,
  actorId: bigint,
  requestCompanyId: bigint,
  input: SaveCompanyRepositoryInput
) => {
  if (input.companyMode === "verified") {
    return await verifiedSaveCompanyTarget(tx, input);
  }

  return await newSaveCompanyTarget(tx, actorId, requestCompanyId, input);
};

const saveCompanyStepOnClient = async (
  tx: TransactionClient,
  actorId: bigint,
  input: SaveCompanyRepositoryInput
) => {
  const request = await requireEditableRequest(tx, actorId, input.requestSlug);
  const oldCompanyId = request.companyId;

  const target = await resolveSaveCompanyTarget(
    tx,
    actorId,
    oldCompanyId,
    input
  );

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
      companyId: target.companyId,
      companyReviewStatus: target.companyReviewStatus,
      studentNotes: encodeStudentNotes(metadata, input.notes),
    },
    select: { id: true },
    where: { id: request.id },
  });

  const deletedOld =
    oldCompanyId === target.companyId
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
      companyName: target.companyName,
      companyReviewStatus: target.companyReviewStatus ?? "none",
      duplicateConfirmed: input.duplicateConfirmed,
      duplicateMatches: [...input.duplicateMatches],
      oldDraftCompanyDeleted: deletedOld,
    },
    requestSlug: request.slug,
  });

  return { requestSlug: request.slug };
};

const documentsProofStateFor = async (
  tx: TransactionClient,
  actorId: bigint,
  request: EditableRequest,
  proofFileSlug: string | null
) => {
  if (proofFileSlug === null) {
    return {
      newFileSlug: null satisfies string | null,
      nextFileId: request.proofOfAcceptanceFileId,
    };
  }

  const proofFile = await requireProofFile(tx, {
    fileSlug: proofFileSlug,
    studentId: actorId,
  });

  const activeFile = await tx.file.findUnique({
    select: { slug: true },
    where: { slug: proofFileSlug },
  });

  return {
    newFileSlug: activeFile?.slug ?? proofFileSlug,
    nextFileId: proofFile.id,
  };
};

const saveDocumentsStepOnClient = async (
  tx: TransactionClient,
  actorId: bigint,
  input: SaveDocumentsRepositoryInput
) => {
  const request = await requireEditableRequest(tx, actorId, input.requestSlug);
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

  const proofState = await documentsProofStateFor(
    tx,
    actorId,
    request,
    input.proofFileSlug
  );

  await tx.externalPlacementRequest.update({
    data: {
      proofOfAcceptanceFileId: proofState.nextFileId,
      studentNotes: encodeStudentNotes(metadata, input.notes),
    },
    select: { id: true },
    where: { id: request.id },
  });

  const previousFileSlug = request.proofOfAcceptanceFile?.slug ?? "none";

  if (proofState.newFileSlug !== null) {
    await auditDraft(tx, {
      action: "external.proof.replace",
      actorId,
      metadata: {
        evidenceType: input.evidenceType,
        evidenceVersion: input.evidenceVersion,
        newFileSlug: proofState.newFileSlug,
        previousEvidenceType,
        previousEvidenceVersion,
        previousFileSlug,
      },
      requestSlug: request.slug,
    });
  }

  await auditDraft(tx, {
    action: "external.documents.save",
    actorId,
    metadata: {
      evidenceType: input.evidenceType,
      evidenceVersion: input.evidenceVersion,
      fileSlug: proofState.newFileSlug ?? previousFileSlug,
    },
    requestSlug: request.slug,
  });

  return { requestSlug: request.slug };
};

const ensureSubmitEligibility = async (
  tx: TransactionClient,
  actorId: bigint,
  requestId: bigint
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

  const otherRequest = await tx.externalPlacementRequest.findFirst({
    select: { slug: true },
    where: {
      id: { not: requestId },
      status: { in: [...ongoingRequestStatuses] },
      studentId: actorId,
    },
  });

  if (otherRequest !== null) {
    throw conflictError("external_other_registration_in_progress");
  }
};

const isUnchangedApprovedSubmission = (
  request: EditableRequest,
  metadata: ExternalRequestMetadata
) =>
  request.company.status === "verified" &&
  request.status === "needs_revision" &&
  metadata.submittedCompanyFingerprint.length > 0 &&
  metadata.submittedCompanyFingerprint === metadata.companyFingerprint &&
  (request.companyReviewStatus === "approved" ||
    request.companyReviewStatus === "not_required");

const resolveSubmitCompanyReview = async (
  tx: TransactionClient,
  request: EditableRequest,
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
      nextManagerReviewReason: null,
      nextReviewedByManagerId: null,
    } satisfies SubmitCompanyReview;
  }

  if (isUnchangedApprovedSubmission(request, metadata)) {
    return {
      companyReviewStatus:
        request.companyReviewStatus === "not_required"
          ? "not_required"
          : "approved",
      nextManagerReviewReason: request.managerReviewReason,
      nextReviewedByManagerId: request.reviewedByManagerId,
    } satisfies SubmitCompanyReview;
  }

  await tx.company.update({
    data: { status: "pending_verification" },
    select: { id: true },
    where: { id: request.company.id },
  });

  return {
    companyReviewStatus: "pending",
    nextManagerReviewReason: null,
    nextReviewedByManagerId: null,
  } satisfies SubmitCompanyReview;
};

const submitRequestOnClient = async (
  tx: TransactionClient,
  actorId: bigint,
  input: SubmitRepositoryInput
) => {
  const request = await requireEditableRequest(tx, actorId, input.requestSlug);

  const proofFile = await requireProofFile(tx, {
    fileSlug: request.proofOfAcceptanceFile?.slug ?? "",
    studentId: actorId,
  });

  await ensureSubmitEligibility(tx, actorId, request.id);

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

  const review = await resolveSubmitCompanyReview(tx, request, metadata);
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

  await auditDraft(tx, {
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

  return {
    companyName: company.registeredName,
    positionTitle: request.positionTitle,
    requestSlug: request.slug,
    submittedAt: submittedAt.toISOString(),
  };
};

const lockAndVerifyConfirmingStudent = async (
  tx: TransactionClient,
  actorId: bigint
) => {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${actorId} FOR UPDATE`;

  const user = await tx.user.findUnique({
    select: {
      archivedAt: true,
      banned: true,
      role: true,
      status: true,
    },
    where: { id: actorId },
  });

  if (
    user === null ||
    user.role !== "student" ||
    user.status !== "active" ||
    user.banned ||
    user.archivedAt !== null
  ) {
    throw conflictError("external_account_inactive_confirmation");
  }
};

const requireConfirmableRequest = async (
  tx: TransactionClient,
  actorId: bigint,
  requestSlug: string
) => {
  const request = await loadOwnedRequestBasicRow(tx, actorId, requestSlug);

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

  return request;
};

const ensureCompanyConfirmable = (request: BasicRequest) => {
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
};

const confirmingEnrollmentOrFail = async (
  tx: TransactionClient,
  actorId: bigint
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
      status: "enrolled",
      studentId: actorId,
      term: { status: "active" },
    },
  });

  if (enrollment === null) {
    throw conflictError("external_not_enrolled_active_term");
  }

  if (enrollment.program.status !== "active") {
    throw conflictError("external_program_inactive_confirmation");
  }

  return enrollment;
};

type ConfirmingEnrollment = Awaited<
  ReturnType<typeof confirmingEnrollmentOrFail>
>;

const adviserForEnrollment = async (
  tx: TransactionClient,
  enrollment: ConfirmingEnrollment
) => {
  const adviserId = await adviserIdForScope(tx, {
    programId: enrollment.programId,
    sectionId: enrollment.sectionId,
    termId: enrollment.termId,
    yearLevel: enrollment.yearLevel,
  });

  const adviser =
    adviserId === null
      ? null
      : await tx.user.findUnique({
          select: { name: true },
          where: { id: adviserId },
        });

  return { adviser, adviserId };
};

const closeCompetingApplications = async (
  tx: TransactionClient,
  actorId: bigint,
  requestSlug: string,
  confirmedAt: Date,
  applications: readonly { id: bigint; slug: string; status: string }[]
) => {
  if (applications.length === 0) {
    return;
  }

  await tx.application.updateMany({
    data: { decidedAt: confirmedAt, status: "closed" },
    where: { id: { in: applications.map((row) => row.id) } },
  });

  await Promise.all(
    applications.map(async (application) => {
      await appendAuditRow(tx, {
        action: "external.confirm.application_closed",
        actorId: String(actorId),
        actorRole: "student",
        metadata: {
          previousStatus: application.status,
          requestSlug,
        },
        outcome: "done",
        reason: "External placement confirmed.",
        targetId: application.slug,
        targetType: "application",
      });
    })
  );
};

const withdrawPendingOffers = async (
  tx: TransactionClient,
  actorId: bigint,
  requestSlug: string,
  confirmedAt: Date,
  offers: readonly {
    application: { slug: string };
    id: bigint;
    slug: string;
    status: string;
  }[]
) => {
  if (offers.length === 0) {
    return;
  }

  await tx.offer.updateMany({
    data: { respondedAt: confirmedAt, status: "withdrawn" },
    where: { id: { in: offers.map((row) => row.id) } },
  });

  await Promise.all(
    offers.map(async (offer) => {
      await appendAuditRow(tx, {
        action: "external.confirm.offer_withdrawn",
        actorId: String(actorId),
        actorRole: "student",
        metadata: {
          applicationSlug: offer.application.slug,
          previousStatus: offer.status,
          requestSlug,
        },
        outcome: "done",
        reason: "External placement confirmed.",
        targetId: offer.slug,
        targetType: "offer",
      });
    })
  );
};

const withdrawOtherRequests = async (
  tx: TransactionClient,
  actorId: bigint,
  requestSlug: string,
  confirmedAt: Date,
  requests: readonly { id: bigint; slug: string; status: string }[]
) => {
  if (requests.length === 0) {
    return;
  }

  await tx.externalPlacementRequest.updateMany({
    data: { decidedAt: confirmedAt, status: "withdrawn" },
    where: { id: { in: requests.map((row) => row.id) } },
  });

  await Promise.all(
    requests.map(async (other) => {
      await appendAuditRow(tx, {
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
    })
  );
};

const confirmPlacementOnClient = async (
  tx: TransactionClient,
  actorId: bigint,
  input: { actor: Actor; requestSlug: string }
) => {
  await lockAndVerifyConfirmingStudent(tx, actorId);

  const request = await requireConfirmableRequest(
    tx,
    actorId,
    input.requestSlug
  );

  ensureCompanyConfirmable(request);

  const enrollment = await confirmingEnrollmentOrFail(tx, actorId);
  const { adviser, adviserId } = await adviserForEnrollment(tx, enrollment);
  const confirmedAt = new Date();

  const placement = await tx.placement.create({
    data: {
      adviserId,
      companyId: request.company.id,
      confirmedAt,
      enrollmentId: enrollment.id,
      externalRequestId: request.id,
      positionTitle: request.positionTitle,
      programId: enrollment.programId,
      requiredHoursSnapshot: enrollment.program.requiredHoursDefault,
      schedule: request.schedule,
      sectionId: enrollment.sectionId,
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

  const competingApplications = await tx.application.findMany({
    orderBy: { appliedAt: "desc" },
    select: { id: true, slug: true, status: true },
    where: {
      status: { in: [...competingApplicationStatuses] },
      studentId: actorId,
    },
  });

  await closeCompetingApplications(
    tx,
    actorId,
    request.slug,
    confirmedAt,
    competingApplications
  );

  const pendingOffers = await tx.offer.findMany({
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
  });

  await withdrawPendingOffers(
    tx,
    actorId,
    request.slug,
    confirmedAt,
    pendingOffers
  );

  const otherRequests = await tx.externalPlacementRequest.findMany({
    orderBy: { updatedAt: "desc" },
    select: { id: true, slug: true, status: true },
    where: {
      id: { not: request.id },
      status: { in: [...ongoingRequestStatuses] },
      studentId: actorId,
    },
  });

  await withdrawOtherRequests(
    tx,
    actorId,
    request.slug,
    confirmedAt,
    otherRequests
  );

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
      closedApplicationSlugs: competingApplications.map((row) => row.slug),
      closedRequestCount: otherRequests.length,
      closedRequestSlugs: otherRequests.map((row) => row.slug),
      companyName: request.company.registeredName,
      companySlug: request.company.slug,
      confirmedAt: confirmedAt.toISOString(),
      placementSlug: placement.slug,
      positionTitle: request.positionTitle,
      requiredHoursSnapshot: enrollment.program.requiredHoursDefault,
      withdrawnOfferCount: pendingOffers.length,
      withdrawnOfferSlugs: pendingOffers.map((row) => row.slug),
    },
    requestSlug: request.slug,
  });

  return {
    adviserName: adviser?.name ?? null,
    closedApplicationCount: competingApplications.length,
    closedApplicationSlugs: competingApplications.map((row) => row.slug),
    closedRequestCount: otherRequests.length,
    closedRequestSlugs: otherRequests.map((row) => row.slug),
    companyName: request.company.registeredName,
    confirmedAt: confirmedAt.toISOString(),
    placementSlug: placement.slug,
    positionTitle: request.positionTitle,
    requiredHoursSnapshot: enrollment.program.requiredHoursDefault,
    withdrawnOfferCount: pendingOffers.length,
    withdrawnOfferSlugs: pendingOffers.map((row) => row.slug),
  } satisfies ConfirmSummaryRecord;
};

const buildPrismaExternalRegistrationRepository = (db: Database) => ({
  listRequests: (studentId: string) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "read_external_requests"),
      try: async () => {
        const id = requireBigInt(studentId, "student_record_missing");

        const rows = await db.externalPlacementRequest.findMany({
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

        return row === null
          ? null
          : ({
              companyName: row.company.registeredName,
              status: row.status,
            } satisfies OngoingPlacementRecord);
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

        return row === null
          ? null
          : ({
              companyName: row.company.registeredName,
              companyReviewStatus: row.companyReviewStatus,
              positionTitle: row.positionTitle,
              slug: row.slug,
              status: row.status,
            } satisfies OngoingRequestRecord);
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

        return row?.slug ?? null;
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

        return rows.map(mapVerifiedCompany);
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
        const file = await db.file.findUnique({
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

        return file === null
          ? null
          : ({
              fileName: file.originalFilename,
              mimeType: file.mimeType,
              scanStatus: file.scanStatus,
              sizeBytes: Number(file.sizeBytes),
              slug: file.slug,
              storageKey: file.storageKey,
              uploadedById: String(file.uploadedById),
            } satisfies ProofFileRecord);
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

        const row = await db.externalPlacementRequest.findFirst({
          select: requestSelect,
          where: { slug: requestSlug, studentId: id },
        });

        if (row === null) {
          return null;
        }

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

        const history: HistoryRecord[] = historyRows.map((entry, index) => ({
          action: entry.action,
          createdAt: entry.createdAt.toISOString(),
          key: `${entry.action}:${entry.createdAt.toISOString()}:${index}`,
          metadata: historyMetadataOf(entry.newValues),
          reason: entry.reason,
        }));

        const currentProofSlug = row.proofOfAcceptanceFile?.slug ?? null;

        const versionEntries = proofVersionEntriesFor(
          history,
          currentProofSlug
        );

        const proofVersions = await proofVersionsForDetail(
          db,
          id,
          versionEntries
        );

        const detail = mapDetail(
          row,
          history,
          applicationRows.map((application) => ({
            companyName: application.posting.company.registeredName,
            positionTitle: application.posting.positionTitle,
            slug: application.slug,
            status: application.status,
          })),
          offerRows.map((offer) => ({
            applicationSlug: offer.application.slug,
            slug: offer.slug,
            status: offer.status,
          })),
          otherRequestRows.map((other) => ({
            companyName: other.company.registeredName,
            slug: other.slug,
            status: other.status,
          })),
          activeEnrollment?.program.requiredHoursDefault ?? null,
          proofVersions
        );

        return {
          ...detail,
          institutionId:
            userRow?.institutionId === null ||
            userRow?.institutionId === undefined
              ? null
              : String(userRow.institutionId),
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

        const row = await db.externalPlacementRequest.findFirst({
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

        if (row === null) {
          return null;
        }

        if (fileSlug === null || fileSlug.length === 0) {
          return row.proofOfAcceptanceFile === null
            ? null
            : proofRecordOf(row.proofOfAcceptanceFile);
        }

        const auditRows = await db.auditLog.findMany({
          select: { newValues: true },
          where: {
            action: "external.proof.replace",
            entitySlug: requestSlug,
            entityType: "external_placement_request",
          },
        });

        const allowedSlugs = allowedProofSlugsFor(
          row.proofOfAcceptanceFile?.slug ?? null,
          auditRows
        );

        return await proofDownloadFileFor(db, id, fileSlug, allowedSlugs);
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

        return await runOnClient(
          db,
          async (tx) => await createDraftOnClient(tx, actorId, input)
        );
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

        return await runOnClient(
          db,
          async (tx) => await saveCompanyStepOnClient(tx, actorId, input)
        );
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

        return await runOnClient(
          db,
          async (tx) => await saveDocumentsStepOnClient(tx, actorId, input)
        );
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

        return await runOnClient(
          db,
          async (tx) => await submitRequestOnClient(tx, actorId, input)
        );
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

        return await runOnClient(
          db,
          async (tx) => await confirmPlacementOnClient(tx, actorId, input)
        );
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

        return mapDetail(row, [], [], [], []);
      },
    }),
});

export const createPrismaExternalRegistrationRepository = () =>
  repositoryOnActiveDatabase(buildPrismaExternalRegistrationRepository);
