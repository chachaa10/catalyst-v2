import type {
  StudentApplicationDetail,
  StudentApplicationListItem,
} from "@catalyst-v2/core/applications";

export type ApplicationTab =
  | "all"
  | "drafts"
  | "active"
  | "interviews"
  | "offers"
  | "history";

export type ApplicationsCounts = Record<
  Exclude<ApplicationTab, "drafts">,
  number
>;

export type ApplicationsPageData =
  | {
      kind: "error";
      message: string;
      ownerKey: string;
      tab: ApplicationTab;
    }
  | {
      counts: ApplicationsCounts;
      items: StudentApplicationListItem[];
      kind: "ready";
      ownerKey: string;
      tab: ApplicationTab;
    };

export type ApplicationDetailPageData =
  | {
      application: StudentApplicationDetail;
      applicationId: string;
      kind: "ready";
    }
  | {
      applicationId: string;
      kind: "error";
      message: string;
    };
