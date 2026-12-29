export const queueRoles = [
  "programs",
  "activations",
  "corrections",
  "alerts",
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

export const placementNearEndDays = 14;

export const adminHomeCards = (
  counts: AdminQueueCounts,
  work: {
    programs: number;
    activations: number;
    corrections: number;
    alerts: number;
  }
) => [
  {
    href: "/admin?queue=programs#work-items",
    key: "programs",
    label: "Programs without Advisers",
    value: work.programs,
  },
  {
    href: "/admin/corrections",
    key: "corrections",
    label: "Pending account corrections",
    value: work.corrections,
  },
  {
    href: "/admin?queue=activations#work-items",
    key: "activations",
    label: "Failed activation emails",
    value: work.activations,
  },
  {
    href: "/admin/system-health",
    key: "alerts",
    label: "Unresolved system alerts",
    value: work.alerts,
  },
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
    href: "/admin/audit?action=override",
    key: "open-overrides",
    label: "Open overrides",
    value: counts.openOverrides,
  },
];
