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
import {
  enqueueProposal,
  withdrawProposal,
} from "@core/modules/verification/verification.public";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { DateTime, Effect, Predicate } from "effect";

import {
  placementConflictError,
  placementDatabaseError,
  placementForbiddenError,
  placementNotFoundError,
  placementValidationError,
} from "./placement-errors";
import { commitPlacementWrite } from "./placement-writes";
import type {
  DetailRecord,
  ExternalRegistrationRepository,
  HistoryRecord,
  VerifiedCompanyRecord,
} from "./ports/external-registration-repository";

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
    interviews: readonly string[];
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

type HistoryMetadata = NonNullable<HistoryRecord["metadata"]>;

const metaString = (value: HistoryMetadata[string] | undefined) =>
  Predicate.isString(value) ? value : null;

const metaNumber = (value: HistoryMetadata[string] | undefined) =>
  Predicate.isNumber(value) && Number.isFinite(value) ? value : 0;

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

const requireVerifiedCompany = (
  repo: ExternalRegistrationRepository,
  companySlug: string
) =>
  Effect.gen(function* loadVerifiedCompany() {
    const company = yield* repo.getVerifiedCompanyCandidate(companySlug);

    if (company === null) {
      return yield* placementValidationError(
        "external_company_verified_required"
      );
    }

    return company;
  });

const loadEditableDetail = (
  repo: ExternalRegistrationRepository,
  actor: Actor,
  requestId: string
) =>
  Effect.gen(function* loadEditableRequest() {
    const existing = yield* repo.getEditRecord(actor.userId, requestId);

    if (existing === null) {
      return yield* placementNotFoundError("registration_request");
    }

    if (existing.status !== "draft" && existing.status !== "needs_revision") {
      return yield* placementConflictError("external_request_locked_change");
    }

    return existing;
  });

const draftCompanyStep = (
  repo: ExternalRegistrationRepository,
  input: SaveCompanyStepServiceInput
) =>
  Effect.gen(function* resolveDraftCompanyStep() {
    if (input.companyMode === "verified") {
      yield* requireVerifiedCompany(repo, input.companySlug);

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

const commitNewCompanyStep = (
  repo: ExternalRegistrationRepository,
  input: SaveCompanyStepServiceInput,
  existing: DetailRecord,
  matches: readonly DuplicateMatch[]
) =>
  Effect.gen(function* commitNewCompany() {
    if (input.company === null) {
      return yield* placementValidationError(
        "external_company_details_required"
      );
    }

    const fingerprint = fingerprintFromNewCompany(input.company);

    const canUpdateExisting =
      existing.companyMode === "new" &&
      existing.companySource === "student_submitted" &&
      existing.companyStatus !== "verified";

    const matchIds = duplicateMatchIds(matches);

    const metadata: ExternalRequestMetadata = {
      ...metadataFromDetail(existing),
      companyAddressLine: input.company.addressLine,
      companyCity: input.company.cityMunicipality,
      companyFingerprint: fingerprint,
      companyMode: "new",
      duplicateConfirmed: input.confirmNewCompany,
      duplicateMatches: matchIds,
    };

    yield* commitPlacementWrite(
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
        metadata,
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

const saveExistingCompanyStep = (
  repo: ExternalRegistrationRepository,
  input: SaveCompanyStepServiceInput,
  existing: DetailRecord
) =>
  Effect.gen(function* saveExistingCompany() {
    if (input.companyMode === "verified") {
      yield* requireVerifiedCompany(repo, input.companySlug);

      const metadata: ExternalRequestMetadata = {
        ...metadataFromDetail(existing),
        companyAddressLine: "",
        companyCity: "",
        companyFingerprint: "",
        companyMode: "verified",
        duplicateConfirmed: false,
        duplicateMatches: [],
      };

      yield* commitPlacementWrite(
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
          metadata,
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
        requestSlug: existing.slug,
        requiresConfirmation: true,
      } satisfies CompanyStepResult;
    }

    return yield* commitNewCompanyStep(repo, input, existing, matches);
  });

const validateProofFileSlug = (
  repo: ExternalRegistrationRepository,
  actor: Actor,
  proofFileSlug: string | null
) =>
  Effect.gen(function* checkProofFileSlug() {
    if (proofFileSlug === null) {
      return true;
    }

    const file = yield* repo.getProofFileRecord(proofFileSlug);

    if (file === null) {
      return yield* placementValidationError("external_proof_required");
    }

    const problem = validateProofRecord({
      actor,
      fileName: file.fileName,
      mimeType: file.mimeType,
      scanStatus: file.scanStatus,
      sizeBytes: file.sizeBytes,
      uploadedById: file.uploadedById,
    });

    if (problem !== null) {
      return yield* placementValidationError(problem);
    }

    return true;
  });

const draftValidationProblem = (input: CreateDraftServiceInput) => {
  if (input.evidenceVersion.trim().length === 0) {
    return "external_evidence_version_required";
  }

  const internshipProblem = validateInternshipFields(input.internship);

  if (internshipProblem !== null) {
    return internshipProblem;
  }

  return validateSupervisorFields(input.supervisor);
};

const resolveDraftCompany = (
  repo: ExternalRegistrationRepository,
  input: CreateDraftServiceInput
) =>
  Effect.gen(function* resolveDraftCompanyEffect() {
    if (input.companyMode === "verified") {
      yield* requireVerifiedCompany(repo, input.companySlug);

      return {
        fingerprint: "",
        kind: "ready" as const,
        matches: [] satisfies DuplicateMatch[],
      };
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
        kind: "confirmation" as const,
        result: {
          duplicateMatches: matches,
          requestSlug: null,
          requiresConfirmation: true,
        } satisfies CompanyStepResult,
      };
    }

    return {
      fingerprint: fingerprintFromNewCompany(input.company),
      kind: "ready" as const,
      matches,
    };
  });

const draftMetadataOf = (
  input: CreateDraftServiceInput,
  fingerprint: string,
  matches: readonly DuplicateMatch[]
) => {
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
    supervisorAdditionalContact: input.supervisor.supervisorAdditionalContact,
    supervisorDepartment: input.supervisor.supervisorDepartment,
    supervisorEmail: input.supervisor.supervisorEmail,
    supervisorPhone: input.supervisor.supervisorPhone,
    supervisorPosition: input.supervisor.supervisorPosition,
  };

  return metadata;
};

const validateSubmitCompany = (
  repo: ExternalRegistrationRepository,
  detail: DetailRecord
) =>
  Effect.gen(function* checkSubmitCompany() {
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
      return yield* placementValidationError("external_duplicate_unconfirmed");
    }

    return true;
  });

const submitMetadataOf = (detail: DetailRecord) => {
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

  return metadata;
};

export const createExternalRegistrationServiceWith = (
  repo: ExternalRegistrationRepository
) => {
  const loadOwnedDetail = (actor: Actor, requestId: string) =>
    Effect.gen(function* loadOwned() {
      const detail = yield* repo.getDetail(actor.userId, requestId);

      if (detail === null) {
        return yield* placementNotFoundError("registration_request");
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

        return yield* commitPlacementWrite(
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
          return yield* draftCompanyStep(repo, input);
        }

        const existing = yield* loadEditableDetail(
          repo,
          input.actor,
          input.requestId
        );

        return yield* saveExistingCompanyStep(repo, input, existing);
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

        yield* commitPlacementWrite(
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

        yield* commitPlacementWrite(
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

        const existing = yield* loadEditableDetail(
          repo,
          input.actor,
          input.requestId
        );

        yield* validateProofFileSlug(repo, input.actor, input.proofFileSlug);

        if (existing.proofFile === null && input.proofFileSlug === null) {
          return yield* placementValidationError("external_proof_required");
        }

        const metadata: ExternalRequestMetadata = {
          ...metadataFromDetail(existing),
          evidenceType: input.evidenceType,
          evidenceVersion: input.evidenceVersion,
        };

        yield* commitPlacementWrite(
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
        const problem = draftValidationProblem(input);

        if (problem !== null) {
          return yield* placementValidationError(problem);
        }

        yield* validateProofFileSlug(repo, input.actor, input.proofFileSlug);

        const company = yield* resolveDraftCompany(repo, input);

        if (company.kind === "confirmation") {
          return company.result;
        }

        const metadata = draftMetadataOf(
          input,
          company.fingerprint,
          company.matches
        );

        const result = yield* commitPlacementWrite(
          "save_draft",
          repo.createDraft({
            actor: input.actor,
            company: input.company,
            companyFingerprint: company.fingerprint,
            companyMode: input.companyMode,
            companySlug:
              input.companyMode === "verified" ? input.companySlug : null,
            duplicateConfirmed: input.confirmNewCompany,
            duplicateMatches: duplicateMatchIds(company.matches),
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
          duplicateMatches: company.matches,
          requestSlug: result.requestSlug,
          requiresConfirmation: false,
        } satisfies CompanyStepResult;
      }),

    submitRequest: (input: {
      actor: Actor;
      requestId: string;
      business?: string;
    }) =>
      Effect.gen(function* submitRequest() {
        yield* requireStudent(input.actor);
        const detail = yield* loadOwnedDetail(input.actor, input.requestId);

        if (detail.status !== "draft" && detail.status !== "needs_revision") {
          return yield* placementConflictError(
            "external_request_locked_submit"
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
          return yield* placementValidationError(detailProblem);
        }

        yield* validateSubmitCompany(repo, detail);
        const metadata = submitMetadataOf(detail);

        return yield* commitPlacementWrite(
          "submit_registration",
          Effect.gen(function* submitRegistrationWithVerification() {
            const outcome = yield* repo.submitRequest({
              business: input.business ?? "",
              actor: input.actor,
              metadata,
              notes: detail.notes,
              requestSlug: detail.slug,
            });

            const { value } = outcome;

            if (value.pendingProposal !== null) {
              const enqueued = yield* enqueueProposal(
                input.actor,
                value.pendingProposal.reference,
                BigInt(value.pendingProposal.companyId),
                input.business ?? ""
              ).pipe(
                Effect.mapError((cause) =>
                  placementDatabaseError("submit_registration", cause)
                )
              );

              if (!enqueued) {
                return yield* placementValidationError(
                  "external_host_evidence_required"
                );
              }
            }

            return { ...outcome, value };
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

        return yield* commitPlacementWrite(
          "withdraw_request",
          Effect.gen(function* withdrawWithVerification() {
            const outcome = yield* repo.withdrawRequest({
              actor: input.actor,
              reason: input.reason,
              requestSlug: input.requestId,
            });

            const applicantId = toBigIntId(input.actor.userId);

            if (applicantId !== null) {
              yield* withdrawProposal(applicantId, input.requestId).pipe(
                Effect.mapError((cause) =>
                  placementDatabaseError("withdraw_request", cause)
                )
              );
            }

            return outcome;
          })
        );
      }),

    reviews: (actor: Actor) =>
      Effect.gen(function* reviews() {
        if (actor.role !== "adviser") {
          return yield* placementForbiddenError("queue_adviser_only");
        }

        const rows = yield* repo.reviews(actor.userId);

        return rows.map(
          ({
            slug,
            student,
            company,
            positionTitle,
            supervisor,
            contact,
            location,
            schedule,
            proof,
          }) => ({
            slug,
            student,
            company,
            positionTitle,
            supervisor,
            contact,
            location,
            schedule,
            proof,
          })
        );
      }),
    reviewProof: (actor: Actor, slug: string) =>
      Effect.gen(function* reviewProof() {
        if (actor.role !== "adviser") {
          return yield* placementForbiddenError("queue_adviser_only");
        }

        const [row] = yield* repo.reviews(actor.userId, slug);

        if (!row) {
          return yield* placementNotFoundError("file");
        }

        return { storageKey: row.storageKey, fileName: row.proof };
      }),
    approveRequest: (input: { actor: Actor; requestId: string }) =>
      Effect.gen(function* approveRequest() {
        if (input.actor.role !== "adviser") {
          return yield* placementForbiddenError("queue_adviser_only");
        }

        return yield* commitPlacementWrite(
          "submit_registration",
          repo.approveRequest({
            actor: input.actor,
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

        return yield* commitPlacementWrite(
          "confirm_external_placement",
          Effect.gen(function* confirmAndCloseRecruitment() {
            const outcome = yield* repo.confirmPlacement({
              actor: input.actor,
              requestSlug: input.requestId,
            });

            const closeRecruitmentForPlacement = yield* Effect.tryPromise({
              catch: (cause) =>
                placementDatabaseError("confirm_external_placement", cause),
              try: async () => {
                const applications =
                  await import("@core/modules/applications/applications.public");

                return applications.closeRecruitmentForPlacement;
              },
            });

            const closed = yield* closeRecruitmentForPlacement({
              studentId: BigInt(input.actor.userId),
              now: yield* DateTime.nowAsDate,
            }).pipe(
              Effect.mapError((cause) =>
                placementDatabaseError("confirm_external_placement", cause)
              )
            );

            return {
              ...outcome,
              value: { ...outcome.value, ...closed },
              auditEvents: outcome.auditEvents.map((event) =>
                event.action === "external.confirm"
                  ? { ...event, metadata: { ...event.metadata, ...closed } }
                  : event
              ),
            };
          })
        );
      }),

    discardDraft: (input: { actor: Actor; requestId: string }) =>
      Effect.gen(function* discardDraft() {
        yield* requireStudent(input.actor);

        return yield* commitPlacementWrite(
          "discard_draft",
          repo.discardDraft({
            actor: input.actor,
            requestSlug: input.requestId,
          })
        );
      }),
  };
};
