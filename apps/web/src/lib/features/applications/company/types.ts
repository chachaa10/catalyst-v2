import type {
  ApplicationDetail,
  ApplicationOfferContext,
  ApplicationOutcome,
  ApplicationRow,
  ApplicationStatus,
} from "@catalyst-v2/core/applications";
import type { PostingRow } from "@catalyst-v2/core/internships";

import type { RoleHomeAccount } from "#lib/features/role-home/role-home.ts";

export interface ApplicationsFilters {
  branchId: string;
  outcome: ApplicationOutcome | "";
  postingId: string;
  read: "" | "read" | "unread";
  search: string;
  status: ApplicationStatus | "";
}

export interface ApplicationsBulkResultView {
  applicationId: string;
  currentOutcome: ApplicationOutcome | null;
  currentRecordVersion: number | null;
  outcome: string | null;
  reason: string | null;
  result: "skipped" | "updated";
  studentName: string | null;
}

export interface ApplicationsPageData {
  account: RoleHomeAccount;
  filters: ApplicationsFilters;
  items: ApplicationRow[];
  postings: PostingRow[];
  selectedPosting: PostingRow | null;
}

export interface ApplicationDetailPageData {
  account: RoleHomeAccount;
  application: ApplicationDetail;
  offerContext: ApplicationOfferContext;
}

export interface ApplicationComparePageData {
  account: RoleHomeAccount;
  applications: ApplicationDetail[];
  candidates: ApplicationRow[];
  error: string | null;
  postingId: string;
  selectedIds: string[];
}
