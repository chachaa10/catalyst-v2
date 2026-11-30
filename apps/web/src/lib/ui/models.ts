import type { Snippet } from "svelte";

import { accentCycle, accentText, statusAccent } from "./accent.ts";
import type { Accent } from "./accent.ts";
import type { IconName } from "./icons.ts";
import type { Tone } from "./tone.ts";

// Shared props and maps for thin Catalyst wrappers.
// Each wrapper keeps its legacy API and delegates to a shadcn primitive.

// Button maps legacy names to shadcn variants.
export type LegacyButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type LegacyButtonSize = "md" | "sm";

export interface ButtonProps {
  children: Snippet;
  href?: string;
  variant?: LegacyButtonVariant;
  size?: LegacyButtonSize;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  class?: string;
  onclick?: (event: MouseEvent) => void;
  title?: string;
  "aria-label"?: string;
}

// Local mirror of shadcn button variants. The wrapper use site is
// checked by svelte-check against the real ButtonVariant type.
type ShadcnButtonVariant = "default" | "secondary" | "ghost" | "destructive";
type ShadcnButtonSize = "default" | "sm";

export const buttonVariantMap: Record<
  LegacyButtonVariant,
  ShadcnButtonVariant
> = {
  danger: "destructive",
  ghost: "ghost",
  primary: "default",
  secondary: "secondary",
};

export const buttonSizeMap: Record<LegacyButtonSize, ShadcnButtonSize> = {
  md: "default",
  sm: "sm",
};

// Notice maps legacy tones to shadcn alert variants.
export type NoticeTone = "info" | "success" | "warning" | "error" | "dangerous";
export type VisualTone = "info" | "success" | "warning" | "error";

export interface NoticeProps {
  children: Snippet;
  tone?: NoticeTone;
  title?: string;
  class?: string;
}

export const toVisualTone = (value: NoticeTone): VisualTone =>
  value === "dangerous" ? "error" : value;

export const noticeLabels: Record<VisualTone, string> = {
  error: "Error",
  info: "Info",
  success: "Success",
  warning: "Warning",
};

export interface NoticeStyle {
  icon: IconName;
  surface: string;
  border: string;
  tile: string;
  text: string;
}

const errorNoticeStyle: NoticeStyle = {
  border: "border-danger/30",
  icon: "alert-circle",
  surface: "bg-danger-soft",
  text: "text-danger-ink",
  tile: "bg-danger-ink text-danger-soft",
};

const infoNoticeStyle: NoticeStyle = {
  border: "border-primary/30",
  icon: "info",
  surface: "bg-primary-soft",
  text: "text-primary-ink",
  tile: "bg-primary text-primary-foreground",
};

const successNoticeStyle: NoticeStyle = {
  border: "border-success/30",
  icon: "badge-check",
  surface: "bg-success-soft",
  text: "text-success-ink",
  tile: "bg-success-ink text-success-soft",
};

const warningNoticeStyle: NoticeStyle = {
  border: "border-warning/40",
  icon: "alert-triangle",
  surface: "bg-warning-soft",
  text: "text-warning-ink",
  tile: "bg-warning-ink text-warning-soft",
};

export const noticeStyles: Record<VisualTone, NoticeStyle> = {
  error: errorNoticeStyle,
  info: infoNoticeStyle,
  success: successNoticeStyle,
  warning: warningNoticeStyle,
};

// Panel keeps brand padding scale on a shadcn card.
export type PanelPadding = "none" | "sm" | "md" | "lg";

export interface PanelProps {
  children: Snippet;
  padding?: PanelPadding;
  dashed?: boolean;
  raised?: boolean;
  class?: string;
}

export const panelPaddingClass: Record<PanelPadding, string> = {
  lg: "p-6 sm:p-8",
  md: "p-5 sm:p-6",
  none: "py-0 gap-0",
  sm: "p-4",
};

// Field keeps its standalone label and error layout.
export interface FieldProps {
  children: Snippet;
  for: string;
  label: string;
  error?: string;
  helper?: string;
  optional?: boolean;
  class?: string;
}

// Tabs map record tabs to shadcn tab primitives.
export interface Tab {
  id: string;
  label: string;
  panel: Snippet;
  accent?: Accent;
  count?: number;
  icon?: IconName;
}

export interface TabsProps {
  label: string;
  name?: string;
  tabs: Tab[];
}

// Status dot pairs shadcn badge shape with brand tones.
export interface StatusDotProps {
  label: string;
  tone?: Tone;
  class?: string;
}

export const statusDotTones: Record<Tone, string> = {
  active: "bg-success-soft text-success-ink",
  closed: "bg-muted text-muted-foreground",
  info: "bg-primary-soft text-primary-ink",
  pending: "bg-warning-soft text-warning-ink",
  suspended: "bg-danger-soft text-danger-ink",
};

// Summary band cards keep label icons and accent order.
export interface SummaryItem {
  accent?: Accent;
  icon?: IconName;
  label: string;
  tone?: Tone;
  value: string;
}

export interface SummaryBandProps {
  items: SummaryItem[];
}

export const summaryLabelIcons: Record<string, IconName> = {
  "Account status": "badge-check",
  Accreditation: "award",
  "Active placements": "briefcase",
  Adviser: "user",
  "Approved time": "clock",
  "Audit events": "history",
  "Course requirement": "calendar",
  Courses: "book-open",
  "Decided cases": "check-square",
  "Decision date": "calendar",
  Email: "mail",
  "Employer confirmed": "badge-check",
  Members: "users",
  "Open cases": "folder",
  Placement: "building",
  Postings: "briefcase",
  Program: "book-open",
  Remaining: "clock",
  Reopened: "refresh",
  Role: "user",
  Section: "layers",
  "Section course": "book-open",
  Start: "calendar",
  Status: "badge-check",
  Students: "graduation-cap",
  Supervisor: "user",
  Term: "calendar",
  "Uploaded by": "user",
  "Year level": "layers",
};

export const summaryFallbackIcon: IconName = "circle-dot";

export const summaryAccentFor = (item: SummaryItem, index: number): Accent =>
  item.accent ??
  (item.tone
    ? statusAccent[item.tone]
    : (accentCycle[index % accentCycle.length] ?? "blue"));

export const summaryIconFor = (item: SummaryItem): IconName =>
  item.icon ?? summaryLabelIcons[item.label] ?? summaryFallbackIcon;

export const summaryColumnsFor = (count: number): string => {
  if (count >= 4) {
    return "sm:grid-cols-2 lg:grid-cols-4";
  }
  if (count === 3) {
    return "sm:grid-cols-3";
  }
  return "sm:grid-cols-2";
};

// Headers keep brand layout with icon tiles.
export interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: IconName;
  accent?: Accent;
  children?: Snippet;
}

export interface SectionHeadingProps {
  title: string;
  caption?: string;
  icon?: IconName;
  accent?: Accent;
  children?: Snippet;
}

export interface EmptyStateProps {
  description?: string;
  title: string;
  icon?: IconName;
  accent?: Accent;
  children?: Snippet;
}

export interface ActionLinkProps {
  description: string;
  href: string;
  label: string;
  icon: IconName;
  accent?: Accent;
}

// Record chain keeps brand step circles.
export type StepState = "done" | "current" | "pending";

export interface ChainStep {
  description: string;
  label: string;
  state: StepState;
}

export interface RecordChainProps {
  steps: ChainStep[];
}

export const recordCircles: Record<StepState, string> = {
  current: "bg-warning-ink text-warning-soft",
  done: "border border-success/30 bg-success-soft text-success-ink",
  pending: "border border-border bg-background text-muted-foreground",
};

// Icon tile keeps brand sizes on accent tiles.
export interface IconTileProps {
  name: IconName;
  accent?: Accent;
  size?: "sm" | "md" | "lg";
  class?: string;
}

export const iconTileSizes: Record<
  "sm" | "md" | "lg",
  { box: string; icon: string }
> = {
  lg: { box: "size-12 rounded-xl", icon: "size-5" },
  md: { box: "size-10 rounded-lg", icon: "size-4.5" },
  sm: { box: "size-8 rounded-lg", icon: "size-4" },
};

// Icon keeps the custom path set for legacy names.
export interface IconProps {
  name: IconName;
  class?: string;
  strokeWidth?: number;
  label?: string;
}

// Password policy maps score bands to shadcn progress.
export interface PasswordPolicyProps {
  value?: string;
  class?: string;
}

export const passwordLabels = ["None", "Weak", "Medium", "Strong"];

export const passwordTones = [
  "text-muted-foreground",
  "text-danger-ink",
  "text-warning-ink",
  "text-success-ink",
];

export const passwordBars = [
  "bg-border",
  "bg-danger",
  "bg-warning",
  "bg-success",
];

export interface PasswordView {
  grade: number;
  label: string;
  tone: string;
  bar: string;
}

export const passwordView = (value: string, score: number): PasswordView => {
  const grade = value.length === 0 ? 0 : Math.max(score, 1);
  return {
    bar: passwordBars[grade] ?? "bg-border",
    grade,
    label: passwordLabels[grade] ?? "None",
    tone: passwordTones[grade] ?? "text-muted-foreground",
  };
};

// Tabs accent helper for trigger icons.
export const tabIconClass = (accent?: Accent): string =>
  accentText[accent ?? "stone"];
