import type { Component } from "svelte";

/**
 * An icon component that accepts a class and ARIA attributes.
 * Lucide Svelte icons and most SVG icon components match this shape.
 */
export type IconComponent = Component<{
  class?: string;
  "aria-hidden"?: boolean | "true" | "false";
}>;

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
