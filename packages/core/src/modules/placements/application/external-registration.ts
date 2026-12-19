import type { Database } from "@catalyst-v2/db";
import type { Actor } from "@core/shared/actor";
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { Effect } from "effect";

import type {
  CompanyMode,
  DuplicateMatch,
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
  companyFingerprint,
  dateOrderProblem,
  duplicateMatchIds,
  duplicateMatchesFor,
  emptyExternalRequestMetadata,
  evidenceTypeLabels,
  publicCompanyOption,
  supervisorContactOf,
} from "../domain/external-registration";
import {
  createPrismaExternalRegistrationRepository,
  type DetailRecord,
  type HistoryRecord,
  type VerifiedCompanyRecord,
} from "../persistence/prisma-external-registration-repository";

const allowedProofMimeTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

const requireStudent = (actor: Actor) =>
  actor.role === "student"
    ? Effect.void
    : Effect.fail(
        forbiddenError(
          "External internship registration belongs to a student account."
        )
      );

const recordToPublicCompany = (company: VerifiedCompanyRecord) =>
  publicCompanyOption(company);

const validateProofRecord = (input: {
  actor: Actor;
  fileName: string;
  mimeType: string;
  scanStatus: string;
  sizeBytes: number;
  uploadedById: string;
}) => {
  if (input.uploadedById !== input.actor.userId) {
    return "Upload the proof of acceptance from your own account.";
  }

  if (!allowedProofMimeTypes.has(input.mimeType)) {
    return "Upload a PDF, JPG, or PNG file.";
  }

  if (input.scanStatus === "infected") {
    return "The file did not pass the safety check. Upload a different file.";
  }

  if (input.sizeBytes > 10 * 1024 * 1024) {
    return "The file is larger than 10 MB.";
  }

  if (input.fileName.trim().length === 0) {
    return "The uploaded file has no name.";
  }

  return null;
};

const metadataFromDetail = (detail: DetailRecord): ExternalRequestMetadata => ({
  ...detail.metadata,
});

const fingerprintFromNewCompany = (company: NewCompanyInput) =>
  companyFingerprint({
    address: combineAddress(company.addressLine, company.cityMunicipality),
    businessEmail: company.businessEmail,
    businessPhone: company.businessPhone,
    description: company.description,
    industry: company.industry,
    registeredName: company.registeredName,
    representativeEmail: company.representativeEmail,
    representativeFullName: company.representativeFullName,
    representativePhone: company.representativePhone,
    representativePosition: company.representativePosition,
    website: company.website,
  });

const fingerprintFromDetail = (detail: DetailRecord) =>
  companyFingerprint({
    address: detail.address,
    businessEmail: detail.companyContactEmail,
    businessPhone: detail.companyContactPhone,
    description: detail.companyDescription ?? "",
    industry: detail.companyIndustry,
    registeredName: detail.companyName,
    representativeEmail: detail.representative?.email ?? "",
    representativeFullName: detail.representative?.fullName ?? "",
    representativePhone: detail.representative?.phoneNumber ?? "",
    representativePosition: detail.representative?.position ?? "",
    website: detail.companyWebsite ?? "",
  });

const companyInputFromDetail = (detail: DetailRecord): NewCompanyInput => ({
  addressLine: detail.addressLine,
  businessEmail: detail.companyContactEmail,
  businessPhone: detail.companyContactPhone,
  cityMunicipality: detail.companyCity,
  description: detail.companyDescription ?? "",
  industry: detail.companyIndustry,
  registeredName: detail.companyName,
  representativeEmail: detail.representative?.email ?? "",
  representativeFullName: detail.representative?.fullName ?? "",
  representativePhone: detail.representative?.phoneNumber ?? "",
  representativePosition: detail.representative?.position ?? "",
  website: detail.companyWebsite ?? "",
});

export interface ExternalRequestListItem {
  readonly companyName: string;
  readonly companyReviewStatus: string | null;
  readonly positionTitle: string;
  readonly slug: string;
  readonly status: ExternalRequestStatus;
  readonly submittedAt: string | null;
  readonly updatedAt: string;
}

export interface ExternalDashboardView {
  readonly ongoingPlacement: {
    readonly companyName: string;
    readonly status: string;
  } | null;
  readonly ongoingRequest: {
    readonly companyName: string;
    readonly companyReviewStatus: string | null;
    readonly positionTitle: string;
    readonly slug: string;
    readonly status: ExternalRequestStatus;
  } | null;
  readonly ownerKey: string;
  readonly requests: readonly ExternalRequestListItem[];
}

export interface ExternalConfirmationView {
  readonly adviserName: string | null;
  readonly closedApplicationCount: number;
  readonly closedRequestCount: number;
  readonly companyName: string;
  readonly confirmedAt: string;
  readonly placementSlug: string | null;
  readonly positionTitle: string;
  readonly requiredHoursSnapshot: number;
  readonly withdrawnOfferCount: number;
}

export interface ExternalRequestDetailView {
  readonly address: string;
  readonly addressLine: string;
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
  readonly competingApplications: readonly {
    readonly companyName: string;
    readonly positionTitle: string;
    readonly slug: string;
    readonly status: string;
  }[];
  readonly confirmation: ExternalConfirmationView | null;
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
  readonly managerReviewReason: string | null;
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
  readonly placement: {
    readonly adviserName: string | null;
    readonly confirmedAt: string;
    readonly requiredHoursSnapshot: number;
    readonly slug: string;
    readonly status: string;
  } | null;
  readonly positionTitle: string;
  readonly requiredHoursSnapshot: number | null;
  readonly proofFile: {
    readonly fileName: string;
    readonly mimeType: string;
    readonly scanStatus: string;
    readonly sizeBytes: number;
  } | null;
  readonly proofVersions: readonly {
    readonly evidenceTypeLabel: string;
    readonly fileName: string;
    readonly fileSlug: string;
    readonly mimeType: string;
    readonly scanStatus: string;
    readonly sizeBytes: number;
    readonly versionLabel: string;
  }[];
  readonly representative: {
    readonly email: string | null;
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
  readonly verifiedCompany: {
    readonly address: string;
    readonly companyId: string;
    readonly description: string | null;
    readonly industry: string;
    readonly registeredName: string;
    readonly website: string | null;
  } | null;
  readonly workArrangement: string | null;
  readonly workLocation: string;
}

const metaString = (value: unknown) =>
  typeof value === "string" ? value : null;

const metaNumber = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

const confirmationFromHistory = (
  history: readonly HistoryRecord[]
): ExternalConfirmationView | null => {
  const entry = history.find((row) => row.action === "external.confirm");

  if (entry === undefined) {
    return null;
  }

  const meta = entry.metadata;

  if (meta === null) {
    return null;
  }

  return {
    adviserName:
      metaString(meta.adviserName) === "Not assigned"
        ? null
        : metaString(meta.adviserName),
    closedApplicationCount: metaNumber(meta.closedApplicationCount),
    closedRequestCount: metaNumber(meta.closedRequestCount),
    companyName: metaString(meta.companyName) ?? "",
    confirmedAt: metaString(meta.confirmedAt) ?? entry.createdAt,
    placementSlug: metaString(meta.placementSlug),
    positionTitle: metaString(meta.positionTitle) ?? "",
    requiredHoursSnapshot: metaNumber(meta.requiredHoursSnapshot),
    withdrawnOfferCount: metaNumber(meta.withdrawnOfferCount),
  };
};

const toDetailView = (detail: DetailRecord): ExternalRequestDetailView => ({
  address: detail.address,
  addressLine: detail.addressLine,
  adviserReviewReason: detail.adviserReviewReason,
  allowance: detail.allowance,
  companyCity: detail.companyCity,
  companyContactEmail: detail.companyContactEmail,
  companyContactPhone: detail.companyContactPhone,
  companyDescription: detail.companyDescription,
  companyIndustry: detail.companyIndustry,
  companyMode: detail.companyMode,
  companyName: detail.companyName,
  companyReviewStatus: detail.companyReviewStatus,
  companySlug: detail.companySlug,
  companySource: detail.companySource,
  companyStatus: detail.companyStatus,
  companyWebsite: detail.companyWebsite,
  competingApplications: detail.competingApplications,
  confirmation: confirmationFromHistory(detail.history),
  createdAt: detail.createdAt,
  decidedAt: detail.decidedAt,
  evidenceType: detail.evidenceType,
  evidenceTypeLabel: evidenceTypeLabels[detail.evidenceType],
  evidenceVersion: detail.evidenceVersion,
  expectedEndDate: detail.expectedEndDate,
  expectedStartDate: detail.expectedStartDate,
  feedback: detail.feedback,
  history: detail.history,
  managerReviewReason: detail.managerReviewReason,
  notes: detail.notes,
  otherRequests: detail.otherRequests,
  pendingOffers: detail.pendingOffers,
  placement: detail.placement,
  positionTitle: detail.positionTitle,
  requiredHoursSnapshot: detail.requiredHoursSnapshot,
  proofFile:
    detail.proofFile === null
      ? null
      : {
          fileName: detail.proofFile.fileName,
          mimeType: detail.proofFile.mimeType,
          scanStatus: detail.proofFile.scanStatus,
          sizeBytes: detail.proofFile.sizeBytes,
        },
  proofVersions: detail.proofVersions.map((version) => ({
    evidenceTypeLabel: version.evidenceTypeLabel,
    fileName: version.fileName,
    fileSlug: version.fileSlug,
    mimeType: version.mimeType,
    scanStatus: version.scanStatus,
    sizeBytes: version.sizeBytes,
    versionLabel: version.versionLabel,
  })),
  representative:
    detail.representative === null
      ? null
      : {
          email:
            detail.representative.email.trim().length > 0
              ? detail.representative.email
              : null,
          fullName: detail.representative.fullName,
          phoneNumber: detail.representative.phoneNumber,
          position: detail.representative.position,
        },
  responsibilities: detail.responsibilities,
  schedule: detail.schedule,
  slug: detail.slug,
  status: detail.status,
  submittedAt: detail.submittedAt,
  supervisorAdditionalContact: detail.supervisorAdditionalContact,
  supervisorContact: detail.supervisorContact,
  supervisorDepartment: detail.supervisorDepartment,
  supervisorEmail: detail.supervisorEmail,
  supervisorName: detail.supervisorName,
  supervisorPhone: detail.supervisorPhone,
  supervisorPosition: detail.supervisorPosition,
  updatedAt: detail.updatedAt,
  verifiedCompany:
    detail.companyMode === "verified"
      ? {
          address: detail.address,
          companyId: detail.companySlug,
          description: detail.companyDescription,
          industry: detail.companyIndustry,
          registeredName: detail.companyName,
          website: detail.companyWebsite,
        }
      : null,
  workArrangement: detail.workArrangement,
  workLocation: detail.workLocation,
});

export interface CompanyStepResult {
  readonly duplicateMatches: readonly DuplicateMatch[];
  readonly requestSlug: string | null;
  readonly requiresConfirmation: boolean;
}

export interface SaveCompanyStepServiceInput {
  readonly actor: Actor;
  readonly company: NewCompanyInput | null;
  readonly companyMode: CompanyMode;
  readonly companySlug: string;
  readonly confirmNewCompany: boolean;
  readonly requestId: string | null;
}

export interface CreateDraftServiceInput {
  readonly actor: Actor;
  readonly company: NewCompanyInput | null;
  readonly companyMode: CompanyMode;
  readonly companySlug: string;
  readonly confirmNewCompany: boolean;
  readonly evidenceType: EvidenceType;
  readonly evidenceVersion: string;
  readonly internship: InternshipInput;
  readonly proofFileSlug: string;
  readonly supervisor: SupervisorInput;
}

export interface SaveDocumentsServiceInput {
  readonly actor: Actor;
  readonly evidenceType: EvidenceType;
  readonly evidenceVersion: string;
  readonly proofFileSlug: string | null;
  readonly requestId: string;
}

const validateInternshipFields = (internship: InternshipInput) => {
  const dateProblem = dateOrderProblem(
    internship.expectedStartDate,
    internship.expectedEndDate
  );

  if (dateProblem !== null) {
    return dateProblem;
  }

  return null;
};

const validateSupervisorFields = (supervisor: SupervisorInput) => {
  if (
    supervisor.supervisorEmail.trim().length === 0 &&
    supervisor.supervisorPhone.trim().length === 0
  ) {
    return "Enter an email address or phone number for the supervisor.";
  }

  if (supervisorContactOf(supervisor.supervisorEmail, supervisor.supervisorPhone).length > 100) {
    return "Keep the supervisor contact details within 100 characters.";
  }

  return null;
};

const validateDetailForSubmit = (
  detail: DetailRecord,
  proof: {
    fileName: string;
    mimeType: string;
    scanStatus: string;
    sizeBytes: number;
    uploadedById: string;
  } | null,
  actor: Actor
) => {
  if (detail.positionTitle.trim().length === 0) {
    return "Enter the internship position title.";
  }

  if (detail.responsibilities.trim().length === 0) {
    return "Describe the internship responsibilities.";
  }

  if (detail.workLocation.trim().length === 0) {
    return "Enter the onsite work location.";
  }

  if (detail.schedule.trim().length === 0) {
    return "Enter the work schedule.";
  }

  const dateProblem = dateOrderProblem(
    detail.expectedStartDate,
    detail.expectedEndDate
  );

  if (dateProblem !== null) {
    return dateProblem;
  }

  if (detail.supervisorName.trim().length === 0) {
    return "Enter the supervisor name.";
  }

  if (detail.supervisorPosition.trim().length === 0) {
    return "Enter the supervisor position.";
  }

  if (
    detail.supervisorContact.trim().length === 0 &&
    detail.supervisorEmail.trim().length === 0 &&
    detail.supervisorPhone.trim().length === 0
  ) {
    return "Enter an email address or phone number for the supervisor.";
  }

  if (detail.evidenceVersion.trim().length === 0) {
    return "Enter the evidence version label.";
  }

  if (proof === null) {
    return "Upload a proof of acceptance before submitting.";
  }

  return validateProofRecord({
    actor,
    fileName: proof.fileName,
    mimeType: proof.mimeType,
    scanStatus: proof.scanStatus,
    sizeBytes: proof.sizeBytes,
    uploadedById: proof.uploadedById,
  });
};

export const createExternalRegistrationService = (db: Database) => {
  const repo = createPrismaExternalRegistrationRepository(db);

  const loadOwnedDetail = (
    actor: Actor,
    requestId: string
  ) =>
    Effect.gen(function* loadOwned() {
      const detail = yield* repo.getDetail(actor.userId, requestId);

      if (detail === null) {
        return yield* notFoundError("Registration request not found.");
      }

      return detail;
    });

  return {
    listDashboard: (input: { actor: Actor }) =>
      Effect.gen(function* listDashboard() {
        yield* requireStudent(input.actor);
        const requests = yield* repo.listRequests(input.actor.userId);
        const ongoingPlacement = yield* repo.findOngoingPlacement(
          input.actor.userId
        );
        const ongoingRequest = yield* repo.findOngoingRequest(
          input.actor.userId
        );
        const ownerKey = yield* repo.studentPublicKey(input.actor.userId);

        if (ownerKey === null) {
          return yield* notFoundError("Student account not found.");
        }

        return {
          ongoingPlacement,
          ongoingRequest,
          ownerKey,
          requests,
        } satisfies ExternalDashboardView;
      }),

    searchVerifiedCompanies: (input: { actor: Actor; query: string }) =>
      Effect.gen(function* searchCompanies() {
        yield* requireStudent(input.actor);
        const query = input.query.trim().toLowerCase();

        if (query.length === 0) {
          return [];
        }

        const tokens = query.split(/\s+/u).filter((token) => token.length > 0);
        const candidates = yield* repo.listVerifiedCompanyCandidates();
        const matches = candidates.filter((candidate) => {
          const haystack = [
            candidate.registeredName,
            candidate.industry,
            candidate.address,
            candidate.description ?? "",
          ]
            .join(" ")
            .toLowerCase();

          return tokens.every((token) => haystack.includes(token));
        });

        return matches.slice(0, 20).map(recordToPublicCompany);
      }),

    getVerifiedCompany: (input: { actor: Actor; companyId: string }) =>
      Effect.gen(function* getVerifiedCompany() {
        yield* requireStudent(input.actor);
        const company = yield* repo.getVerifiedCompanyCandidate(
          input.companyId
        );

        return company === null ? null : recordToPublicCompany(company);
      }),

    getDetail: (input: { actor: Actor; requestId: string }) =>
      Effect.gen(function* getDetail() {
        yield* requireStudent(input.actor);
        const detail = yield* loadOwnedDetail(input.actor, input.requestId);

        return toDetailView(detail);
      }),

    getProofDownload: (input: {
      actor: Actor;
      fileSlug?: string | null;
      requestId: string;
    }) =>
      Effect.gen(function* getProofDownload() {
        yield* requireStudent(input.actor);
        const file = yield* repo.getProofDownload(
          input.actor.userId,
          input.requestId,
          input.fileSlug ?? null
        );

        if (file === null) {
          return yield* notFoundError("File not found.");
        }

        if (file.scanStatus === "infected") {
          return yield* conflictError(
            "The file did not pass the safety check and cannot be downloaded."
          );
        }

        return {
          fileName: file.fileName,
          storageKey: file.storageKey,
        };
      }),

    recordProofUpload: (input: {
      actor: Actor;
      checksumSha256: string | null;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      storageKey: string;
    }) =>
      Effect.gen(function* recordProofUpload() {
        yield* requireStudent(input.actor);

        return yield* repo.recordProofFile({
          actor: input.actor,
          checksumSha256: input.checksumSha256,
          fileName: input.fileName,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          storageKey: input.storageKey,
        });
      }),

    saveCompanyStep: (input: SaveCompanyStepServiceInput) =>
      Effect.gen(function* saveCompanyStep() {
        yield* requireStudent(input.actor);

        if (input.requestId === null) {
          if (input.companyMode === "verified") {
            const company = yield* repo.getVerifiedCompanyCandidate(
              input.companySlug
            );

            if (company === null) {
              return yield* validationError(
                "Choose a verified company from the directory."
              );
            }

            return {
              duplicateMatches: [],
              requestSlug: null,
              requiresConfirmation: false,
            } satisfies CompanyStepResult;
          }

          if (input.company === null) {
            return yield* validationError("Enter the company details.");
          }

          const candidates = yield* repo.listVerifiedCompanyCandidates();
          const matches = duplicateMatchesFor(input.company, candidates);

          if (matches.length > 0 && !input.confirmNewCompany) {
            return {
              duplicateMatches: matches,
              requestSlug: null,
              requiresConfirmation: true,
            } satisfies CompanyStepResult;
          }

          return {
            duplicateMatches: matches,
            requestSlug: null,
            requiresConfirmation: false,
          } satisfies CompanyStepResult;
        }

        const existing = yield* repo.getEditRecord(
          input.actor.userId,
          input.requestId
        );

        if (existing === null) {
          return yield* notFoundError("Registration request not found.");
        }

        if (existing.status !== "draft" && existing.status !== "needs_revision") {
          return yield* conflictError(
            "This request is locked for review. Only drafts and returned requests can change."
          );
        }

        const metadata = metadataFromDetail(existing);

        if (input.companyMode === "verified") {
          const company = yield* repo.getVerifiedCompanyCandidate(
            input.companySlug
          );

          if (company === null) {
            return yield* validationError(
              "Choose a verified company from the directory."
            );
          }

          const nextMetadata: ExternalRequestMetadata = {
            ...metadata,
            companyAddressLine: "",
            companyCity: "",
            companyFingerprint: "",
            companyMode: "verified",
            duplicateConfirmed: false,
            duplicateMatches: [],
          };

          yield* repo.saveCompanyStep({
            actor: input.actor,
            company: null,
            companyAction: "create",
            companyFingerprint: "",
            companyMode: "verified",
            companySlug: input.companySlug,
            duplicateConfirmed: false,
            duplicateMatches: [],
            metadata: nextMetadata,
            notes: existing.notes,
            requestSlug: existing.slug,
            updateCompanySlug: null,
          });

          return {
            duplicateMatches: [],
            requestSlug: existing.slug,
            requiresConfirmation: false,
          } satisfies CompanyStepResult;
        }

        if (input.company === null) {
          return yield* validationError("Enter the company details.");
        }

        const candidates = yield* repo.listVerifiedCompanyCandidates();
        const matches = duplicateMatchesFor(input.company, candidates);

        if (matches.length > 0 && !input.confirmNewCompany) {
          return {
            duplicateMatches: matches,
            requestSlug: existing.slug,
            requiresConfirmation: true,
          } satisfies CompanyStepResult;
        }

        const fingerprint = fingerprintFromNewCompany(input.company);
        const canUpdateExisting =
          existing.companyMode === "new" &&
          existing.companySource === "student_submitted" &&
          existing.companyStatus !== "verified";
        const matchIds = duplicateMatchIds(matches);
        const nextMetadata: ExternalRequestMetadata = {
          ...metadata,
          companyAddressLine: input.company.addressLine,
          companyCity: input.company.cityMunicipality,
          companyFingerprint: fingerprint,
          companyMode: "new",
          duplicateConfirmed: input.confirmNewCompany,
          duplicateMatches: matchIds,
        };

        yield* repo.saveCompanyStep({
          actor: input.actor,
          company: input.company,
          companyAction: canUpdateExisting ? "update" : "create",
          companyFingerprint: fingerprint,
          companyMode: "new",
          companySlug: input.companySlug,
          duplicateConfirmed: input.confirmNewCompany,
          duplicateMatches: matchIds,
          metadata: nextMetadata,
          notes: existing.notes,
          requestSlug: existing.slug,
          updateCompanySlug: canUpdateExisting ? existing.companySlug : null,
        });

        return {
          duplicateMatches: matches,
          requestSlug: existing.slug,
          requiresConfirmation: false,
        } satisfies CompanyStepResult;
      }),

    saveInternshipStep: (input: {
      actor: Actor;
      internship: InternshipInput;
      requestId: string | null;
    }) =>
      Effect.gen(function* saveInternshipStep() {
        yield* requireStudent(input.actor);
        const problem = validateInternshipFields(input.internship);

        if (problem !== null) {
          return yield* validationError(problem);
        }

        if (input.requestId === null) {
          return { requestSlug: null };
        }

        const existing = yield* repo.getEditRecord(
          input.actor.userId,
          input.requestId
        );

        if (existing === null) {
          return yield* notFoundError("Registration request not found.");
        }

        if (existing.status !== "draft" && existing.status !== "needs_revision") {
          return yield* conflictError(
            "This request is locked for review. Only drafts and returned requests can change."
          );
        }

        const metadata: ExternalRequestMetadata = {
          ...metadataFromDetail(existing),
          allowance: input.internship.allowance,
        };

        yield* repo.saveInternshipStep({
          actor: input.actor,
          internship: input.internship,
          metadata,
          notes: input.internship.notes,
          requestSlug: existing.slug,
        });

        return { requestSlug: existing.slug };
      }),

    saveSupervisorStep: (input: {
      actor: Actor;
      requestId: string | null;
      supervisor: SupervisorInput;
    }) =>
      Effect.gen(function* saveSupervisorStep() {
        yield* requireStudent(input.actor);
        const problem = validateSupervisorFields(input.supervisor);

        if (problem !== null) {
          return yield* validationError(problem);
        }

        if (input.requestId === null) {
          return { requestSlug: null };
        }

        const existing = yield* repo.getEditRecord(
          input.actor.userId,
          input.requestId
        );

        if (existing === null) {
          return yield* notFoundError("Registration request not found.");
        }

        if (existing.status !== "draft" && existing.status !== "needs_revision") {
          return yield* conflictError(
            "This request is locked for review. Only drafts and returned requests can change."
          );
        }

        const metadata: ExternalRequestMetadata = {
          ...metadataFromDetail(existing),
          supervisorAdditionalContact:
            input.supervisor.supervisorAdditionalContact,
          supervisorDepartment: input.supervisor.supervisorDepartment,
          supervisorEmail: input.supervisor.supervisorEmail,
          supervisorPhone: input.supervisor.supervisorPhone,
          supervisorPosition: input.supervisor.supervisorPosition,
        };

        yield* repo.saveSupervisorStep({
          actor: input.actor,
          metadata,
          notes: existing.notes,
          requestSlug: existing.slug,
          supervisor: input.supervisor,
          supervisorContact: supervisorContactOf(
            input.supervisor.supervisorEmail,
            input.supervisor.supervisorPhone
          ),
        });

        return { requestSlug: existing.slug };
      }),

    saveDocumentsStep: (input: SaveDocumentsServiceInput) =>
      Effect.gen(function* saveDocumentsStep() {
        yield* requireStudent(input.actor);

        if (input.evidenceVersion.trim().length === 0) {
          return yield* validationError("Enter the evidence version label.");
        }

        const existing = yield* repo.getEditRecord(
          input.actor.userId,
          input.requestId
        );

        if (existing === null) {
          return yield* notFoundError("Registration request not found.");
        }

        if (existing.status !== "draft" && existing.status !== "needs_revision") {
          return yield* conflictError(
            "This request is locked for review. Only drafts and returned requests can change."
          );
        }

        if (input.proofFileSlug !== null) {
          const file = yield* repo.getProofFileRecord(input.proofFileSlug);

          if (file === null) {
            return yield* validationError(
              "Upload a proof of acceptance file."
            );
          }

          const problem = validateProofRecord({
            actor: input.actor,
            fileName: file.fileName,
            mimeType: file.mimeType,
            scanStatus: file.scanStatus,
            sizeBytes: file.sizeBytes,
            uploadedById: file.uploadedById,
          });

          if (problem !== null) {
            return yield* validationError(problem);
          }
        }

        if (existing.proofFile === null && input.proofFileSlug === null) {
          return yield* validationError(
            "Upload a proof of acceptance file."
          );
        }

        const metadata: ExternalRequestMetadata = {
          ...metadataFromDetail(existing),
          evidenceType: input.evidenceType,
          evidenceVersion: input.evidenceVersion,
        };

        yield* repo.saveDocumentsStep({
          actor: input.actor,
          evidenceType: input.evidenceType,
          evidenceVersion: input.evidenceVersion,
          metadata,
          notes: existing.notes,
          proofFileSlug: input.proofFileSlug,
          requestSlug: existing.slug,
        });

        return { requestSlug: existing.slug };
      }),

    createDraft: (input: CreateDraftServiceInput) =>
      Effect.gen(function* createDraft() {
        yield* requireStudent(input.actor);

        if (input.evidenceVersion.trim().length === 0) {
          return yield* validationError("Enter the evidence version label.");
        }

        const internshipProblem = validateInternshipFields(input.internship);

        if (internshipProblem !== null) {
          return yield* validationError(internshipProblem);
        }

        const supervisorProblem = validateSupervisorFields(input.supervisor);

        if (supervisorProblem !== null) {
          return yield* validationError(supervisorProblem);
        }

        const file = yield* repo.getProofFileRecord(input.proofFileSlug);

        if (file === null) {
          return yield* validationError("Upload a proof of acceptance file.");
        }

        const proofProblem = validateProofRecord({
          actor: input.actor,
          fileName: file.fileName,
          mimeType: file.mimeType,
          scanStatus: file.scanStatus,
          sizeBytes: file.sizeBytes,
          uploadedById: file.uploadedById,
        });

        if (proofProblem !== null) {
          return yield* validationError(proofProblem);
        }

        let fingerprint = "";
        let matches: DuplicateMatch[] = [];

        if (input.companyMode === "verified") {
          const company = yield* repo.getVerifiedCompanyCandidate(
            input.companySlug
          );

          if (company === null) {
            return yield* validationError(
              "Choose a verified company from the directory."
            );
          }
        } else {
          if (input.company === null) {
            return yield* validationError("Enter the company details.");
          }

          const candidates = yield* repo.listVerifiedCompanyCandidates();
          matches = duplicateMatchesFor(input.company, candidates);

          if (matches.length > 0 && !input.confirmNewCompany) {
            return {
              duplicateMatches: matches,
              requestSlug: null,
              requiresConfirmation: true,
            } satisfies CompanyStepResult;
          }

          fingerprint = fingerprintFromNewCompany(input.company);
        }

        const metadata: ExternalRequestMetadata = {
          ...emptyExternalRequestMetadata,
          allowance: input.internship.allowance,
          companyAddressLine:
            input.companyMode === "new" && input.company !== null
              ? input.company.addressLine
              : "",
          companyCity:
            input.companyMode === "new" && input.company !== null
              ? input.company.cityMunicipality
              : "",
          companyFingerprint: fingerprint,
          companyMode: input.companyMode,
          duplicateConfirmed: input.confirmNewCompany,
          duplicateMatches: duplicateMatchIds(matches),
          evidenceType: input.evidenceType,
          evidenceVersion: input.evidenceVersion,
          supervisorAdditionalContact:
            input.supervisor.supervisorAdditionalContact,
          supervisorDepartment: input.supervisor.supervisorDepartment,
          supervisorEmail: input.supervisor.supervisorEmail,
          supervisorPhone: input.supervisor.supervisorPhone,
          supervisorPosition: input.supervisor.supervisorPosition,
        };

        const result = yield* repo.createDraft({
          actor: input.actor,
          company: input.company,
          companyFingerprint: fingerprint,
          companyMode: input.companyMode,
          companySlug: input.companyMode === "verified" ? input.companySlug : null,
          duplicateConfirmed: input.confirmNewCompany,
          duplicateMatches: duplicateMatchIds(matches),
          evidenceType: input.evidenceType,
          evidenceVersion: input.evidenceVersion,
          internship: input.internship,
          metadata,
          notes: input.internship.notes,
          proofFileSlug: input.proofFileSlug,
          supervisor: input.supervisor,
          supervisorContact: supervisorContactOf(
            input.supervisor.supervisorEmail,
            input.supervisor.supervisorPhone
          ),
        });

        return {
          duplicateMatches: matches,
          requestSlug: result.requestSlug,
          requiresConfirmation: false,
        } satisfies CompanyStepResult;
      }),

    submitRequest: (input: { actor: Actor; requestId: string }) =>
      Effect.gen(function* submitRequest() {
        yield* requireStudent(input.actor);
        const detail = yield* loadOwnedDetail(input.actor, input.requestId);

        if (detail.status !== "draft" && detail.status !== "needs_revision") {
          return yield* conflictError(
            "This request is locked for review. Only drafts and returned requests can be submitted."
          );
        }

        const proofFile =
          detail.proofFile === null
            ? null
            : yield* repo
                .getProofFileRecord(detail.proofFile.slug)
                .pipe(Effect.orElseSucceed(() => null));
        const detailProblem = validateDetailForSubmit(
          detail,
          proofFile,
          input.actor
        );

        if (detailProblem !== null) {
          return yield* validationError(detailProblem);
        }

        if (detail.companyMode === "verified") {
          const company = yield* repo.getVerifiedCompanyCandidate(
            detail.companySlug
          );

          if (company === null) {
            return yield* conflictError(
              "The verified company is no longer available. Choose a verified company or propose a new one."
            );
          }
        } else {
          const candidates = yield* repo.listVerifiedCompanyCandidates();
          const matches = duplicateMatchesFor(
            companyInputFromDetail(detail),
            candidates
          );

          if (matches.length > 0 && !detail.metadata.duplicateConfirmed) {
            return yield* validationError(
              "Possible duplicate company found. Continue to step 1 and confirm continuing as a new company."
            );
          }
        }

        const fingerprint = fingerprintFromDetail(detail);
        const metadata: ExternalRequestMetadata = {
          ...metadataFromDetail(detail),
          allowance: detail.allowance,
          evidenceType: detail.evidenceType,
          evidenceVersion: detail.evidenceVersion,
          supervisorAdditionalContact: detail.supervisorAdditionalContact,
          supervisorDepartment: detail.supervisorDepartment,
          supervisorEmail: detail.supervisorEmail,
          supervisorPhone: detail.supervisorPhone,
          supervisorPosition: detail.supervisorPosition,
          companyFingerprint: fingerprint,
          companyMode: detail.companyMode,
        };

        return yield* repo.submitRequest({
          actor: input.actor,
          metadata,
          notes: detail.notes,
          requestSlug: detail.slug,
        });
      }),

    withdrawRequest: (input: {
      actor: Actor;
      reason: string;
      requestId: string;
    }) =>
      Effect.gen(function* withdrawRequest() {
        yield* requireStudent(input.actor);

        return yield* repo.withdrawRequest({
          actor: input.actor,
          reason: input.reason,
          requestSlug: input.requestId,
        });
      }),

    confirmPlacement: (input: {
      acknowledged: boolean;
      actor: Actor;
      requestId: string;
    }) =>
      Effect.gen(function* confirmPlacement() {
        yield* requireStudent(input.actor);

        if (!input.acknowledged) {
          return yield* validationError(
            "Tick the acknowledgment before confirming your placement."
          );
        }

        return yield* repo.confirmPlacement({
          actor: input.actor,
          requestSlug: input.requestId,
        });
      }),

    discardDraft: (input: { actor: Actor; requestId: string }) =>
      Effect.gen(function* discardDraft() {
        yield* requireStudent(input.actor);

        return yield* repo.discardDraft({
          actor: input.actor,
          requestSlug: input.requestId,
        });
      }),
  };
};
