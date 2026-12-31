import type { IconSvgElement } from "@hugeicons/svelte";

export interface AppNavItem {
  active: boolean;
  href: string;
  icon: IconSvgElement;
  id: string;
  label: string;
}

export interface AppNavGroup {
  id: string;
  items: readonly AppNavItem[];
  label: string | null;
}

export interface AppBreadcrumb {
  href?: string | undefined;
  label: string;
}
