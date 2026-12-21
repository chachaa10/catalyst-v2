import ArchiveIcon from "@hugeicons/core-free-icons/ArchiveIcon";
import BookOpen01Icon from "@hugeicons/core-free-icons/BookOpen01Icon";
import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
import CalendarRangeIcon from "@hugeicons/core-free-icons/CalendarRangeIcon";
import ChartColumnIcon from "@hugeicons/core-free-icons/ChartColumnIcon";
import GraduationCapIcon from "@hugeicons/core-free-icons/GraduationCapIcon";
import HandshakeIcon from "@hugeicons/core-free-icons/HandshakeIcon";
import HistoryIcon from "@hugeicons/core-free-icons/HistoryIcon";
import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
import KeyRoundIcon from "@hugeicons/core-free-icons/KeyRoundIcon";
import Layers01Icon from "@hugeicons/core-free-icons/Layers01Icon";
import LayoutDashboardIcon from "@hugeicons/core-free-icons/LayoutDashboardIcon";
import LockKeyholeIcon from "@hugeicons/core-free-icons/LockKeyholeIcon";
import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
import UserCogIcon from "@hugeicons/core-free-icons/UserCogIcon";
import UserPlusIcon from "@hugeicons/core-free-icons/UserPlusIcon";
import UserRoundIcon from "@hugeicons/core-free-icons/UserRoundIcon";
import UsersRoundIcon from "@hugeicons/core-free-icons/UsersRoundIcon";
import type { IconSvgElement } from "@hugeicons/svelte";

const pageIcons: readonly { href: string; icon: IconSvgElement }[] = [
  { href: "/admin/staff/invite", icon: UserPlusIcon },
  { href: "/admin/staff", icon: UserCogIcon },
  { href: "/admin/settings/profile", icon: UserRoundIcon },
  { href: "/admin/settings/security", icon: LockKeyholeIcon },
  { href: "/admin/section-courses", icon: GraduationCapIcon },
  { href: "/admin/sections", icon: Layers01Icon },
  { href: "/admin/terms", icon: CalendarRangeIcon },
  { href: "/admin/courses", icon: BookOpen01Icon },
  { href: "/admin/students", icon: UsersRoundIcon },
  { href: "/admin/permissions", icon: KeyRoundIcon },
  { href: "/admin/companies", icon: Building02Icon },
  { href: "/admin/memberships", icon: HandshakeIcon },
  { href: "/admin/verification", icon: ShieldCheckIcon },
  { href: "/admin/placements", icon: Briefcase01Icon },
  { href: "/admin/audit", icon: HistoryIcon },
  { href: "/admin/reports", icon: ChartColumnIcon },
  { href: "/admin/data-requests", icon: InboxIcon },
  { href: "/admin/archive", icon: ArchiveIcon },
  { href: "/admin", icon: LayoutDashboardIcon },
];

const within = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

export const adminPageIcon = (pathname: string) => {
  const match = pageIcons.find((page) => within(pathname, page.href));

  return match?.icon ?? LayoutDashboardIcon;
};
