import type { Tone } from "./tone.ts";

export type Accent = "amber" | "blue" | "green" | "plum" | "red" | "stone";

export const accentTile: Record<Accent, string> = {
  amber: "bg-warning-soft text-warning-ink",
  blue: "bg-primary-soft text-primary-ink",
  green: "bg-success-soft text-success-ink",
  plum: "bg-category-plum-soft text-category-plum",
  red: "bg-danger-soft text-danger-ink",
  stone: "bg-muted text-muted-foreground",
};

export const accentSurface: Record<Accent, string> = {
  amber: "bg-warning-soft",
  blue: "bg-primary-soft",
  green: "bg-success-soft",
  plum: "bg-category-plum-soft",
  red: "bg-danger-soft",
  stone: "bg-muted",
};

export const accentBar: Record<Accent, string> = {
  amber: "bg-warning",
  blue: "bg-primary",
  green: "bg-success",
  plum: "bg-category-plum",
  red: "bg-danger",
  stone: "bg-muted-foreground",
};

export const accentText: Record<Accent, string> = {
  amber: "text-warning-ink",
  blue: "text-primary-ink",
  green: "text-success-ink",
  plum: "text-category-plum",
  red: "text-danger-ink",
  stone: "text-muted-foreground",
};

export const accentRule: Record<Accent, string> = {
  amber: "border-t-warning",
  blue: "border-t-primary",
  green: "border-t-success",
  plum: "border-t-category-plum",
  red: "border-t-danger",
  stone: "border-t-muted-foreground",
};

export const accentChip: Record<Accent, string> = {
  amber: "bg-warning-soft text-warning-ink",
  blue: "bg-primary-soft text-primary-ink",
  green: "bg-success-soft text-success-ink",
  plum: "bg-category-plum-soft text-category-plum",
  red: "bg-danger-soft text-danger-ink",
  stone: "bg-muted text-muted-foreground",
};

export const statusAccent: Record<Tone, Accent> = {
  active: "green",
  closed: "stone",
  info: "blue",
  pending: "amber",
  suspended: "red",
};

export const accentCycle: Accent[] = ["blue", "plum", "green", "amber"];
