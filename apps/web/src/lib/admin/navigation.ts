/**
 * The admin nav holds six groups (ADM-SC-001 to ADM-SC-025).
 * Settings sits in the account menu, not in the nav.
 * The icon name keeps this module free of components, so a test can read it.
 */
export type AdminIconName =
  | "archive"
  | "badge-check"
  | "bar-chart"
  | "book-open"
  | "building"
  | "calendar-days"
  | "calendar-off"
  | "clipboard-list"
  | "clock"
  | "graduation-cap"
  | "history"
  | "inbox"
  | "layout-dashboard"
  | "lock"
  | "users";

export interface AdminNavItem {
  href: string;
  icon: AdminIconName;
  label: string;
}

/** The six admin groups. Each group carries one wayfinding hue. */
export type AdminNavGroupId =
  | "home"
  | "setup"
  | "people"
  | "companies"
  | "records"
  | "output";

export interface AdminNavGroup {
  id: AdminNavGroupId;
  items: AdminNavItem[];
  label: string;
}

export interface AdminCrumb {
  href?: string;
  label: string;
}

export const adminGroups: AdminNavGroup[] = [
  {
    id: "home",
    items: [{ href: "/admin", icon: "layout-dashboard", label: "Home" }],
    label: "Home",
  },
  {
    id: "setup",
    items: [
      { href: "/admin/terms", icon: "calendar-days", label: "Terms" },
      { href: "/admin/sections", icon: "clock", label: "Sections" },
      {
        href: "/admin/section-courses",
        icon: "book-open",
        label: "Section courses",
      },
      { href: "/admin/holidays", icon: "calendar-off", label: "Holidays" },
      { href: "/admin/courses", icon: "graduation-cap", label: "Courses" },
    ],
    label: "Setup",
  },
  {
    id: "people",
    items: [
      { href: "/admin/students", icon: "graduation-cap", label: "Students" },
      { href: "/admin/staff", icon: "users", label: "Staff accounts" },
      { href: "/admin/permissions", icon: "lock", label: "Permission matrix" },
    ],
    label: "People",
  },
  {
    id: "companies",
    items: [
      { href: "/admin/companies", icon: "building", label: "Companies" },
      { href: "/admin/memberships", icon: "users", label: "Memberships" },
      {
        href: "/admin/verification",
        icon: "badge-check",
        label: "Verification cases",
      },
    ],
    label: "Companies",
  },
  {
    id: "records",
    items: [
      {
        href: "/admin/placements",
        icon: "clipboard-list",
        label: "Placements",
      },
      { href: "/admin/audit", icon: "history", label: "Audit trail" },
    ],
    label: "Records",
  },
  {
    id: "output",
    items: [
      { href: "/admin/reports", icon: "bar-chart", label: "Reports" },
      { href: "/admin/archive", icon: "archive", label: "Archive" },
      { href: "/admin/data-requests", icon: "inbox", label: "Data requests" },
    ],
    label: "Output",
  },
];

const settings: AdminNavItem[] = [
  { href: "/admin/settings/profile", icon: "users", label: "Profile" },
  { href: "/admin/settings/security", icon: "lock", label: "Security" },
];

const allItems = [...adminGroups.flatMap((group) => group.items), ...settings];

export const isNavItemActive = (pathname: string, href: string): boolean => {
  if (href === "/admin") {
    return pathname === "/admin";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
};

/** The group that owns a path. A Settings route belongs to People. */
export const groupForPath = (pathname: string): AdminNavGroupId => {
  if (pathname === "/admin") {
    return "home";
  }
  if (pathname.startsWith("/admin/settings")) {
    return "people";
  }
  const match = adminGroups.find((group) =>
    group.items.some((item) => isNavItemActive(pathname, item.href))
  );
  return match?.id ?? "home";
};

export const buildBreadcrumbs = (pathname: string): AdminCrumb[] => {
  const crumbs: AdminCrumb[] = [{ href: "/admin", label: "Admin" }];
  const [match] = allItems
    .filter((item) => isNavItemActive(pathname, item.href))
    .toSorted((left, right) => right.href.length - left.href.length);

  if (!match || match.href === "/admin") {
    return crumbs;
  }

  const group = adminGroups.find((entry) =>
    entry.items.some((item) => item.href === match.href)
  );
  if (group) {
    crumbs.push({ label: group.label });
  }
  crumbs.push({ href: match.href, label: match.label });

  const rest = pathname.slice(match.href.length).split("/").filter(Boolean);
  for (const segment of rest) {
    crumbs.push({ label: decodeURIComponent(segment) });
  }
  return crumbs;
};
