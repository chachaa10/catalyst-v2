import type {
  CompanyMode,
  EvidenceType,
  ExternalDashboardView,
  ExternalRequestDetailView,
  VerifiedCompanyOption,
} from "@catalyst-v2/core/placements";

export type {
  CompanyMode,
  DuplicateMatch,
  EvidenceType,
  ExternalRequestDetailView,
  VerifiedCompanyOption,
} from "@catalyst-v2/core/placements";

export interface ExternalListErrorData {
  readonly kind: "error";
  readonly message: string;
}

export interface ExternalListReadyData extends ExternalDashboardView {
  readonly kind: "ready";
}

export type ExternalListPageData =
  | ExternalListErrorData
  | ExternalListReadyData;

export interface ExternalDetailErrorData {
  readonly kind: "error";
  readonly message: string;
}

export interface ExternalDetailReadyData {
  readonly hostHistory: readonly string[];
  readonly kind: "ready";
  readonly request: ExternalRequestDetailView;
}

export type ExternalDetailPageData =
  | ExternalDetailErrorData
  | ExternalDetailReadyData;

export interface ExternalNewReadyData {
  readonly kind: "ready";
  readonly ownerKey: string;
  readonly query: string;
  readonly request: ExternalRequestDetailView | null;
  readonly searchResults: readonly VerifiedCompanyOption[];
  readonly step: number;
  readonly verifiedCompany: VerifiedCompanyOption | null;
}

export interface ExternalNewBlockedData {
  readonly kind: "blocked";
  readonly placement: {
    readonly companyName: string;
    readonly status: string;
  };
  readonly query: string;
  readonly request: ExternalRequestDetailView | null;
  readonly searchResults: readonly [];
  readonly step: number;
  readonly verifiedCompany: null;
}

export interface ExternalNewErrorData {
  readonly kind: "error";
  readonly message: string;
  readonly query: string;
  readonly request: null;
  readonly searchResults: readonly [];
  readonly step: number;
  readonly verifiedCompany: null;
}

export type ExternalNewPageData =
  | ExternalNewBlockedData
  | ExternalNewErrorData
  | ExternalNewReadyData;

export interface LocalDraft {
  readonly savedAt: number;
  readonly requestSlug: string | null;
  readonly step: number;
  readonly companyMode: CompanyMode;
  readonly selectedCompany: VerifiedCompanyOption | null;
  readonly confirmNewCompany: boolean;
  readonly companyRegisteredName: string;
  readonly companyIndustry: string;
  readonly companyAddressLine: string;
  readonly companyCity: string;
  readonly companyEmail: string;
  readonly companyPhone: string;
  readonly companyWebsite: string;
  readonly companyDescription: string;
  readonly representativeFullName: string;
  readonly representativePosition: string;
  readonly representativeEmail: string;
  readonly representativePhone: string;
  readonly positionTitle: string;
  readonly responsibilities: string;
  readonly workLocation: string;
  readonly schedule: string;
  readonly expectedStartDate: string;
  readonly expectedEndDate: string;
  readonly allowance: string;
  readonly notes: string;
  readonly supervisorName: string;
  readonly supervisorPosition: string;
  readonly supervisorEmail: string;
  readonly supervisorPhone: string;
  readonly supervisorDepartment: string;
  readonly supervisorAdditionalContact: string;
  readonly evidenceType: EvidenceType;
  readonly evidenceVersion: string;
}
