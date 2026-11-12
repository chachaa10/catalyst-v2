import type { Tone } from "./tone.ts";

export type Accent = "amber" | "blue" | "green" | "plum" | "red" | "stone";

export const accentTile: Record<Accent, string> = {
  amber: "bg-lcc-amber-soft text-lcc-amber",
  blue: "bg-lcc-blue-soft text-lcc-cobalt-deep",
  green: "bg-lcc-moss-soft text-lcc-moss",
  plum: "bg-lcc-plum-soft text-lcc-plum",
  red: "bg-lcc-red-soft text-lcc-error",
  stone: "bg-lcc-stone-soft text-lcc-stone",
};

export const accentSurface: Record<Accent, string> = {
  amber: "bg-lcc-amber-soft",
  blue: "bg-lcc-blue-soft",
  green: "bg-lcc-moss-soft",
  plum: "bg-lcc-plum-soft",
  red: "bg-lcc-red-soft",
  stone: "bg-lcc-stone-soft",
};

export const accentBar: Record<Accent, string> = {
  amber: "bg-lcc-amber",
  blue: "bg-lcc-cobalt",
  green: "bg-lcc-moss",
  plum: "bg-lcc-plum",
  red: "bg-lcc-error",
  stone: "bg-lcc-stone",
};

export const accentText: Record<Accent, string> = {
  amber: "text-lcc-amber",
  blue: "text-lcc-cobalt-deep",
  green: "text-lcc-moss",
  plum: "text-lcc-plum",
  red: "text-lcc-error",
  stone: "text-lcc-stone",
};

export const accentRule: Record<Accent, string> = {
  amber: "border-t-lcc-amber",
  blue: "border-t-lcc-cobalt",
  green: "border-t-lcc-moss",
  plum: "border-t-lcc-plum",
  red: "border-t-lcc-error",
  stone: "border-t-lcc-stone",
};

export const accentChip: Record<Accent, string> = {
  amber: "bg-lcc-amber-soft text-lcc-amber",
  blue: "bg-lcc-blue-soft text-lcc-cobalt-deep",
  green: "bg-lcc-moss-soft text-lcc-moss",
  plum: "bg-lcc-plum-soft text-lcc-plum",
  red: "bg-lcc-red-soft text-lcc-error",
  stone: "bg-lcc-stone-soft text-lcc-stone",
};

export const statusAccent: Record<Tone, Accent> = {
  active: "green",
  closed: "stone",
  info: "blue",
  pending: "amber",
  suspended: "red",
};

export const accentCycle: Accent[] = ["blue", "plum", "green", "amber"];
