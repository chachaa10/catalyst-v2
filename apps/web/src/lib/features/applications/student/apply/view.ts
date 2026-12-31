export type DocumentKind = "resume" | "endorsement_letter" | "other";

export const formatFileSize = (bytes: number | null | undefined) => {
  if (
    bytes === null ||
    bytes === undefined ||
    !Number.isFinite(bytes) ||
    bytes <= 0
  ) {
    return "Size not stated";
  }

  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }

  return `${bytes} B`;
};

export const stepLabels: readonly {
  label: string;
  step: 1 | 2 | 3;
  title: string;
}[] = [
  { label: "Details", step: 1, title: "Review your details" },
  { label: "Documents", step: 2, title: "Choose documents" },
  { label: "Review", step: 3, title: "Review and submit" },
];
