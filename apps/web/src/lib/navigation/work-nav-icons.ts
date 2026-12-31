import ArchiveIcon from "@hugeicons/core-free-icons/ArchiveIcon";
import Bookmark01Icon from "@hugeicons/core-free-icons/Bookmark01Icon";
import BookOpen01Icon from "@hugeicons/core-free-icons/BookOpen01Icon";
import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
import Briefcase02Icon from "@hugeicons/core-free-icons/Briefcase02Icon";
import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
import CalendarRangeIcon from "@hugeicons/core-free-icons/CalendarRangeIcon";
import ClipboardListIcon from "@hugeicons/core-free-icons/ClipboardListIcon";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import Compass01Icon from "@hugeicons/core-free-icons/Compass01Icon";
import File02Icon from "@hugeicons/core-free-icons/File02Icon";
import FileCheckIcon from "@hugeicons/core-free-icons/FileCheckIcon";
import Folder01Icon from "@hugeicons/core-free-icons/Folder01Icon";
import FolderOpenIcon from "@hugeicons/core-free-icons/FolderOpenIcon";
import GraduationCapIcon from "@hugeicons/core-free-icons/GraduationCapIcon";
import HelpCircleIcon from "@hugeicons/core-free-icons/HelpCircleIcon";
import HistoryIcon from "@hugeicons/core-free-icons/HistoryIcon";
import Home01Icon from "@hugeicons/core-free-icons/Home01Icon";
import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
import Layers01Icon from "@hugeicons/core-free-icons/Layers01Icon";
import LayoutDashboardIcon from "@hugeicons/core-free-icons/LayoutDashboardIcon";
import LayoutTemplateIcon from "@hugeicons/core-free-icons/LayoutTemplateIcon";
import LockKeyholeIcon from "@hugeicons/core-free-icons/LockKeyholeIcon";
import Megaphone01Icon from "@hugeicons/core-free-icons/Megaphone01Icon";
import Notebook01Icon from "@hugeicons/core-free-icons/Notebook01Icon";
import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
import UserCogIcon from "@hugeicons/core-free-icons/UserCogIcon";
import UserPlusIcon from "@hugeicons/core-free-icons/UserPlusIcon";
import UserRoundIcon from "@hugeicons/core-free-icons/UserRoundIcon";
import UsersRoundIcon from "@hugeicons/core-free-icons/UsersRoundIcon";
import type { IconSvgElement } from "@hugeicons/svelte";

import {
  activePage,
  navigationFor,
  pageId,
  roleConfig,
  sectionOfPath,
  workSections,
} from "./work-nav.ts";
import type { NavigationOptions, RoleKey, WorkNavIcon } from "./work-nav.ts";

export const workNavIcons: Record<WorkNavIcon, IconSvgElement> = {
  archive: ArchiveIcon,
  "book-open": BookOpen01Icon,
  bookmark: Bookmark01Icon,
  briefcase: Briefcase01Icon,
  "briefcase-alt": Briefcase02Icon,
  building: Building02Icon,
  "calendar-range": CalendarRangeIcon,
  "clipboard-list": ClipboardListIcon,
  clock: Clock01Icon,
  compass: Compass01Icon,
  "file-check": FileCheckIcon,
  "file-text": File02Icon,
  folder: Folder01Icon,
  "folder-open": FolderOpenIcon,
  "graduation-cap": GraduationCapIcon,
  "help-circle": HelpCircleIcon,
  history: HistoryIcon,
  home: Home01Icon,
  inbox: InboxIcon,
  layers: Layers01Icon,
  "layout-dashboard": LayoutDashboardIcon,
  "layout-template": LayoutTemplateIcon,
  "lock-keyhole": LockKeyholeIcon,
  megaphone: Megaphone01Icon,
  notebook: Notebook01Icon,
  "shield-check": ShieldCheckIcon,
  "user-cog": UserCogIcon,
  "user-plus": UserPlusIcon,
  "user-round": UserRoundIcon,
  users: UsersRoundIcon,
};

const isWithin = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

const pageIconKey = (role: RoleKey, pathname: string) => {
  const candidates = workSections[role].flatMap((section) =>
    section.pages.map((item) => ({
      href: item.href,
      icon: item.icon ?? section.icon,
    }))
  );

  const routeIcons = roleConfig[role].routeIcons ?? [];

  const matches = [...candidates, ...routeIcons].flatMap((item) =>
    isWithin(pathname, item.href) ? [item] : []
  );

  const [best] = matches.toSorted(
    (left, right) => right.href.length - left.href.length
  );

  return best?.icon ?? null;
};

export const pageIconFor = (role: RoleKey, pathname: string) => {
  const key =
    pageIconKey(role, pathname) ?? sectionOfPath(role, pathname)?.icon;

  return workNavIcons[key ?? "layout-dashboard"];
};

export const navigationGroupsFor = (
  role: RoleKey,
  pathname: string,
  options: NavigationOptions = {}
) => {
  const active = activePage(role, pathname, options);
  const activeId = active ? pageId(active) : null;

  return navigationFor(role, options).map((section) => ({
    id: section.id,
    label: section.id === "home" ? null : section.label,
    items: section.pages.map((item) => ({
      active: activeId !== null && pageId(item) === activeId,
      href: item.href,
      icon: workNavIcons[item.icon ?? section.icon],
      id: pageId(item),
      label: item.label,
    })),
  }));
};
