export type FormStatus = "downloaded" | "draft" | "uploaded";

export interface UploadedMeta {
  fieldCount: number;
  fileName: string;
  kind: "generated" | "scan";
  pageCount: number;
  size: number;
  uploadedAt: string;
}

export interface FormMeta {
  downloadedAt?: string;
  status: FormStatus;
  uploaded?: UploadedMeta;
}

export const initialMeta: () => FormMeta = () => ({ status: "draft" });

export const statusLabel = (meta: FormMeta) => {
  if (meta.status === "uploaded") {
    return "Signed copy uploaded";
  }

  if (meta.status === "downloaded") {
    return "PDF downloaded";
  }

  return "Draft";
};

export const statusTextClass = (meta: FormMeta) => {
  if (meta.status === "uploaded") {
    return "text-state-success-ink";
  }

  if (meta.status === "downloaded") {
    return "text-state-info-ink";
  }

  return "text-muted-foreground";
};

export const statusDotClass = (meta: FormMeta) => {
  if (meta.status === "uploaded") {
    return "bg-state-success-ink";
  }

  if (meta.status === "downloaded") {
    return "bg-state-info-ink";
  }

  return "bg-muted-foreground/50";
};

export const formatUploadSize = (bytes: number) => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const formatWhen = (iso: string) =>
  new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
