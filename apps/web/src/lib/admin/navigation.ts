// Navigation items carry their icon and color accent.
// Keep the groups in the same order as the workspace.
import type { Accent } from "../ui/accent.ts";
import type { IconName } from "../ui/icons.ts";

export interface AdminNavItem {
  accent: Accent;
  href: string;
  icon: IconName;
  label: string;
}

export interface AdminNavGroup {
  accent: Accent;
  items: AdminNavItem[];
  label: string;
}

export interface AdminCrumb {
  href?: string;
  label: string;
}

export const adminGroups: AdminNavGroup[] = [
  {
    accent: "blue",
    items: [
      {
        accent: "blue",
        href: "/admin",
        icon: "layout-dashboard",
        label: "Dashboard",
      },
    ],
    label: "Overview",
  },
  {
    accent: "green",
    items: [
      {
        accent: "green",
        href: "/admin/programs",
        icon: "graduation-cap",
        label: "Programs",
      },
      {
        accent: "green",
        href: "/admin/terms",
        icon: "calendar",
        label: "Terms",
      },
      {
        accent: "green",
        href: "/admin/sections",
        icon: "layers",
        label: "Sections",
      },
      {
        accent: "green",
        href: "/admin/section-courses",
        icon: "book-open",
        label: "Section courses",
      },
      {
        accent: "green",
        href: "/admin/catalog",
        icon: "list",
        label: "Catalog",
      },
    ],
    label: "Academics",
  },
  {
    accent: "plum",
    items: [
      {
        accent: "plum",
        href: "/admin/students",
        icon: "graduation-cap",
        label: "Students",
      },
      {
        accent: "plum",
        href: "/admin/advisers",
        icon: "users",
        label: "Advisers",
      },
      {
        accent: "plum",
        href: "/admin/auditors",
        icon: "shield",
        label: "Auditors",
      },
    ],
    label: "People",
  },
  {
    accent: "amber",
    items: [
      {
        accent: "amber",
        href: "/admin/placements",
        icon: "building",
        label: "Placements",
      },
    ],
    label: "Placements",
  },
  {
    accent: "blue",
    items: [
      {
        accent: "blue",
        href: "/admin/companies",
        icon: "building",
        label: "Companies",
      },
      {
        accent: "blue",
        href: "/admin/memberships",
        icon: "users",
        label: "Memberships",
      },
      { accent: "blue", href: "/admin/moas", icon: "file-text", label: "MOAs" },
      {
        accent: "blue",
        href: "/admin/verification",
        icon: "badge-check",
        label: "Verification cases",
      },
    ],
    label: "Companies",
  },
  {
    accent: "green",
    items: [
      {
        accent: "green",
        href: "/admin/approvals",
        icon: "check-square",
        label: "Approvals",
      },
    ],
    label: "Decisions",
  },
  {
    accent: "plum",
    items: [
      {
        accent: "plum",
        href: "/admin/reports",
        icon: "bar-chart",
        label: "Reports",
      },
    ],
    label: "Reports",
  },
  {
    accent: "amber",
    items: [
      {
        accent: "amber",
        href: "/admin/permissions",
        icon: "lock",
        label: "Permissions",
      },
      {
        accent: "amber",
        href: "/admin/audit",
        icon: "history",
        label: "Audit",
      },
      {
        accent: "amber",
        href: "/admin/archive",
        icon: "archive",
        label: "Archive",
      },
      {
        accent: "amber",
        href: "/admin/data-requests",
        icon: "inbox",
        label: "Data requests",
      },
    ],
    label: "Governance",
  },
  {
    accent: "stone",
    items: [
      {
        accent: "stone",
        href: "/admin/settings/profile",
        icon: "user",
        label: "Profile",
      },
      {
        accent: "stone",
        href: "/admin/settings/security",
        icon: "settings",
        label: "Security",
      },
    ],
    label: "Settings",
  },
];

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const opaqueIdPattern = /^[a-z0-9]{20,}$/iu;
const shortIdPattern = /^[a-z]+-\d+$/iu;

const humanizeSegment = (segment: string) =>
  segment
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

const looksLikeId = (segment: string) =>
  uuidPattern.test(segment) ||
  shortIdPattern.test(segment) ||
  (opaqueIdPattern.test(segment) && /\d/u.test(segment));

export const isNavItemActive = (pathname: string, href: string): boolean => {
  if (href === "/admin") {
    return pathname === "/admin";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
};

export const buildBreadcrumbs = (
  pathname: string,
  groups: AdminNavGroup[] = adminGroups
): AdminCrumb[] => {
  const segments = pathname.split("/").filter(Boolean);
  if (segments[0] !== "admin") {
    return [];
  }

  const trail: AdminCrumb[] = [{ href: "/admin", label: "Admin" }];
  if (segments.length === 1) {
    trail.push({ label: "Dashboard" });
    return trail;
  }

  const [, first] = segments;
  if (!first) {
    return trail;
  }

  const firstHref = `/admin/${first}`;
  const group = groups.find((entry) =>
    entry.items.some((item) => item.href === firstHref)
  );
  const firstItem = group?.items.find((item) => item.href === firstHref);
  if (group && group.label !== firstItem?.label) {
    trail.push({ label: group.label });
  }

  for (let index = 1; index < segments.length; index += 1) {
    const segment = segments[index];
    if (!segment) {
      continue;
    }

    const href = `/admin/${segments.slice(1, index + 1).join("/")}`;
    const item = groups
      .flatMap((entry) => entry.items)
      .find((entry) => entry.href === href);

    let fallbackLabel = humanizeSegment(segment);
    if (segment === "new") {
      fallbackLabel = "New";
    } else if (looksLikeId(segment)) {
      fallbackLabel = "Record";
    }

    const label = item?.label ?? fallbackLabel;
    const isLast = index === segments.length - 1;
    if (isLast || !item) {
      trail.push({ label });
    } else {
      trail.push({ href, label });
    }
  }

  return trail;
};
