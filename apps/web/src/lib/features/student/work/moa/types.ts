export type MoaProposalKindKey = "company_terms" | "revision";

export type MoaProposalStatusKey = "approved" | "rejected" | "submitted";

export interface MoaProposalView {
  agreementReference: string | null;
  createdAt: string;
  documentFileName: string | null;
  key: string;
  kindKey: MoaProposalKindKey;
  kindLabel: string;
  nonCovering: boolean;
  reviewReason: string | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
  statusKey: MoaProposalStatusKey;
  statusLabel: string;
  terms: string;
}

export interface MoaTemplateView {
  fileName: string;
  href: string;
  label: string;
  version: number;
}

export interface MoaPageView {
  canSubmit: boolean;
  companyName: string;
  positionTitle: string;
  proposals: MoaProposalView[];
  template: MoaTemplateView | null;
}

export type MoaPageRead =
  | { kind: "error"; message: string }
  | { kind: "not_found" }
  | { kind: "ready"; value: MoaPageView };

export interface MoaSubmittedFeedback {
  kindLabel: string;
  text: string;
  title: string;
}

export interface MoaActionData {
  error?: string;
  fieldErrors?: Record<string, string>;
  intent?: string;
  submitted?: MoaSubmittedFeedback;
}
