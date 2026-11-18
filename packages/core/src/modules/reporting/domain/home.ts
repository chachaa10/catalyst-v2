/**
 * The admin home counts the work that waits.
 * Each card opens its list with the filter that produced the count.
 */
export const queueRoles = [
  "pending-companies",
  "verification-cases",
  "failed-notices",
  "data-requests",
  "placements-near-end",
  "open-overrides",
] as const;

export type QueueRole = (typeof queueRoles)[number];

export interface AdminTerm {
  code: string;
  endsAt: string;
  id: string;
  name: string;
  startsAt: string;
  state: string;
}

export interface AdminQueueCounts {
  dataRequests: number;
  failedNotices: number;
  openOverrides: number;
  pendingCompanies: number;
  placementsNearEnd: number;
  verificationCases: number;
}

export interface AdminHomeCard {
  href: string;
  key: QueueRole;
  label: string;
  value: number;
}

/** The window for a placement that is near its end. */
export const placementNearEndDays = 14;

export const adminHomeCards = (counts: AdminQueueCounts): AdminHomeCard[] => [
  {
    href: "/admin/companies?status=pending",
    key: "pending-companies",
    label: "Pending companies",
    value: counts.pendingCompanies,
  },
  {
    href: "/admin/verification?status=submitted",
    key: "verification-cases",
    label: "Verification cases",
    value: counts.verificationCases,
  },
  {
    href: "/admin?notice=failed",
    key: "failed-notices",
    label: "Failed notices",
    value: counts.failedNotices,
  },
  {
    href: "/admin/data-requests?status=submitted",
    key: "data-requests",
    label: "Data requests",
    value: counts.dataRequests,
  },
  {
    href: "/admin/placements?ending=14",
    key: "placements-near-end",
    label: "Placements near end",
    value: counts.placementsNearEnd,
  },
  {
    href: "/admin/audit?action=override",
    key: "open-overrides",
    label: "Open overrides",
    value: counts.openOverrides,
  },
];
