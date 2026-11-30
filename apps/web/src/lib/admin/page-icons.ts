import Archive from "@lucide/svelte/icons/archive";
import Briefcase from "@lucide/svelte/icons/briefcase";
import Building2 from "@lucide/svelte/icons/building-2";
import CalendarOff from "@lucide/svelte/icons/calendar-off";
import CalendarRange from "@lucide/svelte/icons/calendar-range";
import ChartColumn from "@lucide/svelte/icons/chart-column";
import Clock from "@lucide/svelte/icons/clock";
import GraduationCap from "@lucide/svelte/icons/graduation-cap";
import Handshake from "@lucide/svelte/icons/handshake";
import History from "@lucide/svelte/icons/history";
import Inbox from "@lucide/svelte/icons/inbox";
import KeyRound from "@lucide/svelte/icons/key-round";
import Layers from "@lucide/svelte/icons/layers";
import LayoutDashboard from "@lucide/svelte/icons/layout-dashboard";
import LockKeyhole from "@lucide/svelte/icons/lock-keyhole";
import ShieldCheck from "@lucide/svelte/icons/shield-check";
import UserCog from "@lucide/svelte/icons/user-cog";
import UserPlus from "@lucide/svelte/icons/user-plus";
import UserRound from "@lucide/svelte/icons/user-round";
import UsersRound from "@lucide/svelte/icons/users-round";

import type { IconComponent } from "#lib/components/app/types.js";

/**
 * The page mark for the admin workspace. The icon names the screen, while the
 * group hue in the shell names the section. The title stays the source of the
 * accessible name.
 */
const pageIcons: readonly { href: string; icon: IconComponent }[] = [
  { href: "/admin/staff/invite", icon: UserPlus },
  { href: "/admin/staff", icon: UserCog },
  { href: "/admin/settings/profile", icon: UserRound },
  { href: "/admin/settings/security", icon: LockKeyhole },
  { href: "/admin/section-courses", icon: GraduationCap },
  { href: "/admin/sections", icon: Layers },
  { href: "/admin/terms", icon: CalendarRange },
  { href: "/admin/holidays", icon: CalendarOff },
  { href: "/admin/courses", icon: Clock },
  { href: "/admin/students", icon: UsersRound },
  { href: "/admin/permissions", icon: KeyRound },
  { href: "/admin/companies", icon: Building2 },
  { href: "/admin/memberships", icon: Handshake },
  { href: "/admin/verification", icon: ShieldCheck },
  { href: "/admin/placements", icon: Briefcase },
  { href: "/admin/audit", icon: History },
  { href: "/admin/reports", icon: ChartColumn },
  { href: "/admin/archive", icon: Archive },
  { href: "/admin/data-requests", icon: Inbox },
  { href: "/admin", icon: LayoutDashboard },
];

const within = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

export const adminPageIcon = (pathname: string): IconComponent => {
  const match = pageIcons.find((page) => within(pathname, page.href));
  return match?.icon ?? LayoutDashboard;
};
