import type {
  StudentApplicationDetail,
  StudentApplicationDraft,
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
      tab: ApplicationTab;
    }
  | {
      counts: ApplicationsCounts;
      drafts: StudentApplicationDraft[];
      draftsCount: number;
      items: StudentApplicationListItem[];
      kind: "ready";
      page: number;
      pageCount: number;
      size: number;
      tab: ApplicationTab;
      total: number;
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
