import Archive from "@lucide/svelte/icons/archive";
import BadgeCheck from "@lucide/svelte/icons/badge-check";
import BarChart3 from "@lucide/svelte/icons/bar-chart-3";
import BookOpen from "@lucide/svelte/icons/book-open";
import Building2 from "@lucide/svelte/icons/building-2";
import CalendarDays from "@lucide/svelte/icons/calendar-days";
import CalendarOff from "@lucide/svelte/icons/calendar-off";
import ClipboardList from "@lucide/svelte/icons/clipboard-list";
import Clock3 from "@lucide/svelte/icons/clock-3";
import GraduationCap from "@lucide/svelte/icons/graduation-cap";
import History from "@lucide/svelte/icons/history";
import Inbox from "@lucide/svelte/icons/inbox";
import LayoutDashboard from "@lucide/svelte/icons/layout-dashboard";
import Lock from "@lucide/svelte/icons/lock";
import Users from "@lucide/svelte/icons/users";
import type { Component } from "svelte";

/**
 * The admin nav holds six groups (ADM-SC-001 to ADM-SC-025).
 * Settings sits in the account menu, not in the nav.
 */
export interface AdminNavItem {
  href: string;
  icon: Component<{ class?: string }>;
  label: string;
}

export interface AdminNavGroup {
  items: AdminNavItem[];
  label: string;
}

export interface AdminCrumb {
  href?: string;
  label: string;
}

export const adminGroups: AdminNavGroup[] = [
  {
    items: [{ href: "/admin", icon: LayoutDashboard, label: "Home" }],
    label: "Home",
  },
  {
    items: [
      { href: "/admin/terms", icon: CalendarDays, label: "Terms" },
      { href: "/admin/sections", icon: Clock3, label: "Sections" },
      {
        href: "/admin/section-courses",
        icon: BookOpen,
        label: "Section courses",
      },
      { href: "/admin/holidays", icon: CalendarOff, label: "Holidays" },
      { href: "/admin/courses", icon: GraduationCap, label: "Courses" },
    ],
    label: "Setup",
  },
  {
    items: [
      { href: "/admin/students", icon: GraduationCap, label: "Students" },
      { href: "/admin/staff", icon: Users, label: "Staff accounts" },
      { href: "/admin/permissions", icon: Lock, label: "Permission matrix" },
    ],
    label: "People",
  },
  {
    items: [
      { href: "/admin/companies", icon: Building2, label: "Companies" },
      { href: "/admin/memberships", icon: Users, label: "Memberships" },
      {
        href: "/admin/verification",
        icon: BadgeCheck,
        label: "Verification cases",
      },
    ],
    label: "Companies",
  },
  {
    items: [
      { href: "/admin/placements", icon: ClipboardList, label: "Placements" },
      { href: "/admin/audit", icon: History, label: "Audit trail" },
    ],
    label: "Records",
  },
  {
    items: [
      { href: "/admin/reports", icon: BarChart3, label: "Reports" },
      { href: "/admin/archive", icon: Archive, label: "Archive" },
      { href: "/admin/data-requests", icon: Inbox, label: "Data requests" },
    ],
    label: "Output",
  },
];

const settings: AdminNavItem[] = [
  { href: "/admin/settings/profile", icon: Users, label: "Profile" },
  { href: "/admin/settings/security", icon: Lock, label: "Security" },
];

const allItems = [...adminGroups.flatMap((group) => group.items), ...settings];

export const isNavItemActive = (pathname: string, href: string): boolean => {
  if (href === "/admin") {
    return pathname === "/admin";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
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
