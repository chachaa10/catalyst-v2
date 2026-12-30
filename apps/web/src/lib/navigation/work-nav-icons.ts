import BookOpen01Icon from "@hugeicons/core-free-icons/BookOpen01Icon";
import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
import ClipboardListIcon from "@hugeicons/core-free-icons/ClipboardListIcon";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import File02Icon from "@hugeicons/core-free-icons/File02Icon";
import GraduationCapIcon from "@hugeicons/core-free-icons/GraduationCapIcon";
import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
import LayoutDashboardIcon from "@hugeicons/core-free-icons/LayoutDashboardIcon";
import UsersRoundIcon from "@hugeicons/core-free-icons/UsersRoundIcon";
import type { IconSvgElement } from "@hugeicons/svelte";

import type { WorkNavIcon } from "./work-nav.ts";

export const workNavIcons: Record<WorkNavIcon, IconSvgElement> = {
  "book-open": BookOpen01Icon,
  briefcase: Briefcase01Icon,
  building: Building02Icon,
  "clipboard-list": ClipboardListIcon,
  clock: Clock01Icon,
  "file-text": File02Icon,
  "graduation-cap": GraduationCapIcon,
  inbox: InboxIcon,
  "layout-dashboard": LayoutDashboardIcon,
  users: UsersRoundIcon,
};
