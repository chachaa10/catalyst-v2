import type { MoaProposalRow } from "@catalyst-v2/core/ojt-records";

import type { ActionFailurePayload } from "#lib/action-payload.ts";
import type { TemplateItemView } from "#lib/features/student/templates/types.ts";

export type MoaProposalKindKey = MoaProposalRow["kind"];

export type MoaProposalStatusKey = MoaProposalRow["status"];

export type MoaProposalView = Pick<
  MoaProposalRow,
  | "agreementReference"
  | "createdAt"
  | "reviewReason"
  | "reviewedAt"
  | "reviewedByName"
  | "terms"
> & {
  documentFileName: string | null;
  key: string;
  kindKey: MoaProposalKindKey;
  kindLabel: string;
  nonCovering: boolean;
  statusKey: MoaProposalStatusKey;
  statusLabel: string;
};

export type MoaTemplateView = Pick<
  TemplateItemView,
  "fileName" | "href" | "label" | "version"
>;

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

export interface MoaActionData extends ActionFailurePayload {
  submitted?: MoaSubmittedFeedback;
}
