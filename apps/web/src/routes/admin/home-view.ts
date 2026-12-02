/** The serializable shape of the Admin Home data. */
import type { NotificationRow } from "@catalyst-v2/core/notifications";
import type {
  AdminHomeCard,
  AdminQueueCounts,
  AdminTerm,
} from "@catalyst-v2/core/reporting";

import type { AdminNextAction, AdminSetupCheck } from "#lib/admin/home.ts";

export interface BlockedStaffView {
  courseIds: string[];
  email: string;
  name: string;
  placementIds: string[];
  reviewRequestIds: string[];
  role: "adviser" | "auditor";
  userId: string;
}

export interface AdminHomeView {
  blockedStaff: BlockedStaffView[];
  cards: AdminHomeCard[];
  counts: AdminQueueCounts;
  failedNotices: NotificationRow[];
  nextAction: AdminNextAction;
  setupChecks: AdminSetupCheck[];
  term: AdminTerm | null;
  unreadNotices: number;
}
