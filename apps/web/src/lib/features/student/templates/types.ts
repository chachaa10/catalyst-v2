export interface TemplateItemView {
  fileName: string;
  href: string;
  instructions: string;
  kind: string;
  label: string;
  locked: boolean;
  lockedReason: string | null;
  publishedAt: string;
  sizeBytes: number;
  variant: string | null;
  version: number;
}

export interface TemplatesListView {
  placement: {
    companyName: string;
    officialMinutes: number;
    pefThresholdMinutes: number | null;
  } | null;
  templates: TemplateItemView[];
}

export type TemplatesLoadResult =
  | { kind: "error"; message: string }
  | { kind: "ready"; value: TemplatesListView };
