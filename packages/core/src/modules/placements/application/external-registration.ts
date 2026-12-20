import type { Database } from "@catalyst-v2/db";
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
} from "@core/modules/placements/domain/external-registration";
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
} from "@core/modules/placements/domain/external-registration";
import { createPrismaExternalRegistrationRepository } from "@core/modules/placements/persistence/prisma-external-registration-repository";
import type {
  DetailRecord,
  HistoryRecord,
  VerifiedCompanyRecord,
} from "@core/modules/placements/persistence/prisma-external-registration-repository";
import type { Actor } from "@core/shared/actor";
import { Effect, Predicate } from "effect";

import {
  placementConflictError,
  placementForbiddenError,
  placementNotFoundError,
  placementValidationError,
} from "./placement-errors";
import type { PlacementValidationReason } from "./placement-errors";
import { inPlacementTransaction } from "./transaction";

const allowedProofMimeTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

const requireStudent = (actor: Actor) =>
  actor.role === "student"
    ? Effect.void
    : Effect.fail(
        placementForbiddenError("external_registration_student_only")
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
    return "external_proof_not_owned";
  }

  if (!allowedProofMimeTypes.has(input.mimeType)) {
    return "external_proof_mime_invalid";
  }

  if (input.scanStatus === "infected") {
    return "external_proof_infected";
  }

  if (input.sizeBytes > 10 * 1024 * 1024) {
    return "external_proof_too_large";
  }

  if (input.fileName.trim().length === 0) {
    return "external_proof_name_missing";
  }

  return null;
};

const metadataFromDetail = (detail: DetailRecord) => ({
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

const companyInputFromDetail = (detail: DetailRecord) => ({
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

const metaString = (
  value: string | number | boolean | string[] | null | undefined
) => (Predicate.isString(value) ? value : null);

const metaNumber = (
  value: string | number | boolean | string[] | null | undefined
) => (Predicate.isNumber(value) && Number.isFinite(value) ? value : 0);

const confirmationFromHistory = (history: readonly HistoryRecord[]) => {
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
      metaString(meta["adviserName"]) === "Not assigned"
        ? null
        : metaString(meta["adviserName"]),
    closedApplicationCount: metaNumber(meta["closedApplicationCount"]),
    closedRequestCount: metaNumber(meta["closedRequestCount"]),
    companyName: metaString(meta["companyName"]) ?? "",
    confirmedAt: metaString(meta["confirmedAt"]) ?? entry.createdAt,
    placementSlug: metaString(meta["placementSlug"]),
    positionTitle: metaString(meta["positionTitle"]) ?? "",
    requiredHoursSnapshot: metaNumber(meta["requiredHoursSnapshot"]),
    withdrawnOfferCount: metaNumber(meta["withdrawnOfferCount"]),
  };
};

const toDetailView = (detail: DetailRecord) => ({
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

interface DraftCompanyState {
  readonly duplicateMatches: DuplicateMatch[];
  readonly fingerprint: string;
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

  return dateProblem === null ? null : "external_date_order_invalid";
};

const validateSupervisorFields = (supervisor: SupervisorInput) => {
  if (
    supervisor.supervisorEmail.trim().length === 0 &&
    supervisor.supervisorPhone.trim().length === 0
  ) {
    return "external_supervisor_contact_required";
  }

  if (
    supervisorContactOf(supervisor.supervisorEmail, supervisor.supervisorPhone)
      .length > 100
  ) {
    return "external_supervisor_contact_too_long";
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
    return "external_internship_position_required";
  }

  if (detail.responsibilities.trim().length === 0) {
    return "external_internship_responsibilities_required";
  }

  if (detail.workLocation.trim().length === 0) {
    return "external_internship_location_required";
  }

  if (detail.schedule.trim().length === 0) {
    return "external_internship_schedule_required";
  }

  const dateProblem = dateOrderProblem(
    detail.expectedStartDate,
    detail.expectedEndDate
  );

  if (dateProblem !== null) {
    return "external_date_order_invalid";
  }

  if (detail.supervisorName.trim().length === 0) {
    return "external_supervisor_name_required";
  }

  if (detail.supervisorPosition.trim().length === 0) {
    return "external_supervisor_position_required";
  }

  if (
    detail.supervisorContact.trim().length === 0 &&
    detail.supervisorEmail.trim().length === 0 &&
    detail.supervisorPhone.trim().length === 0
  ) {
    return "external_supervisor_contact_required";
  }

  if (detail.evidenceVersion.trim().length === 0) {
    return "external_evidence_version_required";
  }

  if (proof === null) {
    return "external_proof_upload_required";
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

export const createExternalRegistrationService = (db?: Database) => {
  db satisfies Database | undefined;
  const repo = createPrismaExternalRegistrationRepository();

  const loadOwnedDetail = (actor: Actor, requestId: string) =>
    Effect.gen(function* loadOwned() {
      const detail = yield* repo.getDetail(actor.userId, requestId);

      if (detail === null) {
        return yield* placementNotFoundError("registration_request");
      }

      return detail;
    });

  const editableRecordOrFail = (actorId: string, requestId: string) =>
    Effect.gen(function* runEditableRecordOrFail() {
      const existing = yield* repo.getEditRecord(actorId, requestId);

      if (existing === null) {
        return yield* placementNotFoundError("registration_request");
      }

      if (existing.status !== "draft" && existing.status !== "needs_revision") {
        return yield* placementConflictError("external_request_locked_change");
      }

      return existing;
    });

  const ensureDocumentsProof = (actor: Actor, proofFileSlug: string | null) =>
    Effect.gen(function* runEnsureDocumentsProof() {
      if (proofFileSlug === null) {
        return true;
      }

      const problem = yield* proofProblemFor(actor, proofFileSlug);

      if (problem !== null) {
        return yield* placementValidationError(problem);
      }

      return true;
    });

  const createCompanyStep = (input: SaveCompanyStepServiceInput) =>
    Effect.gen(function* runCreateCompanyStep() {
      if (input.companyMode === "verified") {
        const company = yield* repo.getVerifiedCompanyCandidate(
          input.companySlug
        );

        if (company === null) {
          return yield* placementValidationError(
            "external_company_verified_required"
          );
        }

        return {
          duplicateMatches: [],
          requestSlug: null,
          requiresConfirmation: false,
        } satisfies CompanyStepResult;
      }

      if (input.company === null) {
        return yield* placementValidationError(
          "external_company_details_required"
        );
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
    });

  const saveVerifiedCompanyStep = (
    input: SaveCompanyStepServiceInput,
    existing: DetailRecord
  ) =>
    Effect.gen(function* runSaveVerifiedCompanyStep() {
      const company = yield* repo.getVerifiedCompanyCandidate(
        input.companySlug
      );

      if (company === null) {
        return yield* placementValidationError(
          "external_company_verified_required"
        );
      }

      const metadata = metadataFromDetail(existing);

      const nextMetadata: ExternalRequestMetadata = {
        ...metadata,
        companyAddressLine: "",
        companyCity: "",
        companyFingerprint: "",
        companyMode: "verified",
        duplicateConfirmed: false,
        duplicateMatches: [],
      };

      yield* inPlacementTransaction(
        "save_company_details",
        repo.saveCompanyStep({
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
        })
      );

      return {
        duplicateMatches: [],
        requestSlug: existing.slug,
        requiresConfirmation: false,
      } satisfies CompanyStepResult;
    });

  const saveNewCompanyStep = (
    input: SaveCompanyStepServiceInput,
    existing: DetailRecord
  ) =>
    Effect.gen(function* runSaveNewCompanyStep() {
      if (input.company === null) {
        return yield* placementValidationError(
          "external_company_details_required"
        );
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
      const metadata = metadataFromDetail(existing);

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

      yield* inPlacementTransaction(
        "save_company_details",
        repo.saveCompanyStep({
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
        })
      );

      return {
        duplicateMatches: matches,
        requestSlug: existing.slug,
        requiresConfirmation: false,
      } satisfies CompanyStepResult;
    });

  const proofProblemFor = (actor: Actor, fileSlug: string) =>
    Effect.gen(function* runProofProblemFor() {
      const file = yield* repo.getProofFileRecord(fileSlug);

      if (file === null) {
        return "external_proof_required" satisfies PlacementValidationReason;
      }

      return validateProofRecord({
        actor,
        fileName: file.fileName,
        mimeType: file.mimeType,
        scanStatus: file.scanStatus,
        sizeBytes: file.sizeBytes,
        uploadedById: file.uploadedById,
      });
    });

  const ensureDraftInput = (input: CreateDraftServiceInput) =>
    Effect.gen(function* runEnsureDraftInput() {
      if (input.evidenceVersion.trim().length === 0) {
        return yield* placementValidationError(
          "external_evidence_version_required"
        );
      }

      const internshipProblem = validateInternshipFields(input.internship);

      if (internshipProblem !== null) {
        return yield* placementValidationError(internshipProblem);
      }

      const supervisorProblem = validateSupervisorFields(input.supervisor);

      if (supervisorProblem !== null) {
        return yield* placementValidationError(supervisorProblem);
      }

      const file = yield* repo.getProofFileRecord(input.proofFileSlug);

      if (file === null) {
        return yield* placementValidationError("external_proof_required");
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
        return yield* placementValidationError(proofProblem);
      }

      return true;
    });

  const draftCompanyState = (input: CreateDraftServiceInput) =>
    Effect.gen(function* runDraftCompanyState() {
      if (input.companyMode === "verified") {
        const company = yield* repo.getVerifiedCompanyCandidate(
          input.companySlug
        );

        if (company === null) {
          return yield* placementValidationError(
            "external_company_verified_required"
          );
        }

        return {
          duplicateMatches: [],
          fingerprint: "",
          requiresConfirmation: false,
        } satisfies DraftCompanyState;
      }

      if (input.company === null) {
        return yield* placementValidationError(
          "external_company_details_required"
        );
      }

      const candidates = yield* repo.listVerifiedCompanyCandidates();
      const matches = duplicateMatchesFor(input.company, candidates);

      if (matches.length > 0 && !input.confirmNewCompany) {
        return {
          duplicateMatches: matches,
          fingerprint: "",
          requiresConfirmation: true,
        } satisfies DraftCompanyState;
      }

      return {
        duplicateMatches: matches,
        fingerprint: fingerprintFromNewCompany(input.company),
        requiresConfirmation: false,
      } satisfies DraftCompanyState;
    });

  const proofFileForDetail = (detail: DetailRecord) =>
    Effect.gen(function* runProofFileForDetail() {
      if (detail.proofFile === null) {
        return null;
      }

      return yield* repo
        .getProofFileRecord(detail.proofFile.slug)
        .pipe(Effect.orElseSucceed(() => null));
    });

  const ensureSubmittableCompany = (detail: DetailRecord) =>
    Effect.gen(function* runEnsureSubmittableCompany() {
      if (detail.companyMode === "verified") {
        const company = yield* repo.getVerifiedCompanyCandidate(
          detail.companySlug
        );

        if (company === null) {
          return yield* placementConflictError("external_company_unavailable");
        }

        return true;
      }

      const candidates = yield* repo.listVerifiedCompanyCandidates();

      const matches = duplicateMatchesFor(
        companyInputFromDetail(detail),
        candidates
      );

      if (matches.length > 0 && !detail.metadata.duplicateConfirmed) {
        return yield* placementValidationError(
          "external_duplicate_unconfirmed"
        );
      }

      return true;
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
          return yield* placementNotFoundError("student_account");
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
          return yield* placementNotFoundError("file");
        }

        if (file.scanStatus === "infected") {
          return yield* placementConflictError(
            "external_file_infected_download"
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

        return yield* inPlacementTransaction(
          "record_proof",
          repo.recordProofFile({
            actor: input.actor,
            checksumSha256: input.checksumSha256,
            fileName: input.fileName,
            mimeType: input.mimeType,
            sizeBytes: input.sizeBytes,
            storageKey: input.storageKey,
          })
        );
      }),

    saveCompanyStep: (input: SaveCompanyStepServiceInput) =>
      Effect.gen(function* saveCompanyStep() {
        yield* requireStudent(input.actor);

        if (input.requestId === null) {
          return yield* createCompanyStep(input);
        }

        const existing = yield* repo.getEditRecord(
          input.actor.userId,
          input.requestId
        );

        if (existing === null) {
          return yield* placementNotFoundError("registration_request");
        }

        if (
          existing.status !== "draft" &&
          existing.status !== "needs_revision"
        ) {
          return yield* placementConflictError(
            "external_request_locked_change"
          );
        }

        if (input.companyMode === "verified") {
          return yield* saveVerifiedCompanyStep(input, existing);
        }

        return yield* saveNewCompanyStep(input, existing);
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
          return yield* placementValidationError(problem);
        }

        if (input.requestId === null) {
          return { requestSlug: null };
        }

        const existing = yield* repo.getEditRecord(
          input.actor.userId,
          input.requestId
        );

        if (existing === null) {
          return yield* placementNotFoundError("registration_request");
        }

        if (
          existing.status !== "draft" &&
          existing.status !== "needs_revision"
        ) {
          return yield* placementConflictError(
            "external_request_locked_change"
          );
        }

        const metadata: ExternalRequestMetadata = {
          ...metadataFromDetail(existing),
          allowance: input.internship.allowance,
        };

        yield* inPlacementTransaction(
          "save_internship_details",
          repo.saveInternshipStep({
            actor: input.actor,
            internship: input.internship,
            metadata,
            notes: input.internship.notes,
            requestSlug: existing.slug,
          })
        );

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
          return yield* placementValidationError(problem);
        }

        if (input.requestId === null) {
          return { requestSlug: null };
        }

        const existing = yield* repo.getEditRecord(
          input.actor.userId,
          input.requestId
        );

        if (existing === null) {
          return yield* placementNotFoundError("registration_request");
        }

        if (
          existing.status !== "draft" &&
          existing.status !== "needs_revision"
        ) {
          return yield* placementConflictError(
            "external_request_locked_change"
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

        yield* inPlacementTransaction(
          "save_supervisor_details",
          repo.saveSupervisorStep({
            actor: input.actor,
            metadata,
            notes: existing.notes,
            requestSlug: existing.slug,
            supervisor: input.supervisor,
            supervisorContact: supervisorContactOf(
              input.supervisor.supervisorEmail,
              input.supervisor.supervisorPhone
            ),
          })
        );

        return { requestSlug: existing.slug };
      }),

    saveDocumentsStep: (input: SaveDocumentsServiceInput) =>
      Effect.gen(function* saveDocumentsStep() {
        yield* requireStudent(input.actor);

        if (input.evidenceVersion.trim().length === 0) {
          return yield* placementValidationError(
            "external_evidence_version_required"
          );
        }

        const existing = yield* editableRecordOrFail(
          input.actor.userId,
          input.requestId
        );

        yield* ensureDocumentsProof(input.actor, input.proofFileSlug);

        if (existing.proofFile === null && input.proofFileSlug === null) {
          return yield* placementValidationError("external_proof_required");
        }

        const metadata: ExternalRequestMetadata = {
          ...metadataFromDetail(existing),
          evidenceType: input.evidenceType,
          evidenceVersion: input.evidenceVersion,
        };

        yield* inPlacementTransaction(
          "save_acceptance_evidence",
          repo.saveDocumentsStep({
            actor: input.actor,
            evidenceType: input.evidenceType,
            evidenceVersion: input.evidenceVersion,
            metadata,
            notes: existing.notes,
            proofFileSlug: input.proofFileSlug,
            requestSlug: existing.slug,
          })
        );

        return { requestSlug: existing.slug };
      }),

    createDraft: (input: CreateDraftServiceInput) =>
      Effect.gen(function* createDraft() {
        yield* requireStudent(input.actor);
        yield* ensureDraftInput(input);

        const companyState = yield* draftCompanyState(input);

        if (companyState.requiresConfirmation) {
          return {
            duplicateMatches: companyState.duplicateMatches,
            requestSlug: null,
            requiresConfirmation: true,
          } satisfies CompanyStepResult;
        }

        const draftCompany = input.companyMode === "new" ? input.company : null;

        const metadata: ExternalRequestMetadata = {
          ...emptyExternalRequestMetadata,
          allowance: input.internship.allowance,
          companyAddressLine: draftCompany?.addressLine ?? "",
          companyCity: draftCompany?.cityMunicipality ?? "",
          companyFingerprint: companyState.fingerprint,
          companyMode: input.companyMode,
          duplicateConfirmed: input.confirmNewCompany,
          duplicateMatches: duplicateMatchIds(companyState.duplicateMatches),
          evidenceType: input.evidenceType,
          evidenceVersion: input.evidenceVersion,
          supervisorAdditionalContact:
            input.supervisor.supervisorAdditionalContact,
          supervisorDepartment: input.supervisor.supervisorDepartment,
          supervisorEmail: input.supervisor.supervisorEmail,
          supervisorPhone: input.supervisor.supervisorPhone,
          supervisorPosition: input.supervisor.supervisorPosition,
        };

        const result = yield* inPlacementTransaction(
          "save_draft",
          repo.createDraft({
            actor: input.actor,
            company: input.company,
            companyFingerprint: companyState.fingerprint,
            companyMode: input.companyMode,
            companySlug:
              input.companyMode === "verified" ? input.companySlug : null,
            duplicateConfirmed: input.confirmNewCompany,
            duplicateMatches: duplicateMatchIds(companyState.duplicateMatches),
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
          })
        );

        return {
          duplicateMatches: companyState.duplicateMatches,
          requestSlug: result.requestSlug,
          requiresConfirmation: false,
        } satisfies CompanyStepResult;
      }),

    submitRequest: (input: { actor: Actor; requestId: string }) =>
      Effect.gen(function* submitRequest() {
        yield* requireStudent(input.actor);
        const detail = yield* loadOwnedDetail(input.actor, input.requestId);

        if (detail.status !== "draft" && detail.status !== "needs_revision") {
          return yield* placementConflictError(
            "external_request_locked_submit"
          );
        }

        const proofFile = yield* proofFileForDetail(detail);

        const detailProblem = validateDetailForSubmit(
          detail,
          proofFile,
          input.actor
        );

        if (detailProblem !== null) {
          return yield* placementValidationError(detailProblem);
        }

        yield* ensureSubmittableCompany(detail);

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

        return yield* inPlacementTransaction(
          "submit_registration",
          repo.submitRequest({
            actor: input.actor,
            metadata,
            notes: detail.notes,
            requestSlug: detail.slug,
          })
        );
      }),

    withdrawRequest: (input: {
      actor: Actor;
      reason: string;
      requestId: string;
    }) =>
      Effect.gen(function* withdrawRequest() {
        yield* requireStudent(input.actor);

        return yield* inPlacementTransaction(
          "withdraw_request",
          repo.withdrawRequest({
            actor: input.actor,
            reason: input.reason,
            requestSlug: input.requestId,
          })
        );
      }),

    confirmPlacement: (input: {
      acknowledged: boolean;
      actor: Actor;
      requestId: string;
    }) =>
      Effect.gen(function* confirmPlacement() {
        yield* requireStudent(input.actor);

        if (!input.acknowledged) {
          return yield* placementValidationError(
            "external_placement_acknowledgment_required"
          );
        }

        return yield* inPlacementTransaction(
          "confirm_external_placement",
          repo.confirmPlacement({
            actor: input.actor,
            requestSlug: input.requestId,
          })
        );
      }),

    discardDraft: (input: { actor: Actor; requestId: string }) =>
      Effect.gen(function* discardDraft() {
        yield* requireStudent(input.actor);

        return yield* inPlacementTransaction(
          "discard_draft",
          repo.discardDraft({
            actor: input.actor,
            requestSlug: input.requestId,
          })
        );
      }),
  };
};
