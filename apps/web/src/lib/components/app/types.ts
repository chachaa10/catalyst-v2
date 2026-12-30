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

export type StatusTone =
  | "success"
  | "warning"
  | "danger"
  | "active"
  | "neutral"
  | "attention";

export type BannerTone = "info" | "success" | "warning" | "error";

export interface FilterChip {
  id: string;
  label: string;
}

export type ChainStepState = "done" | "current" | "pending";

export interface ChainStep {
  title: string;
  description?: string;
  state: ChainStepState;
  meta?: string;
}
