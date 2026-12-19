import type { StatusTone } from "#lib/components/app/types.ts";

export const protectedFieldLabels: Record<string, string> = {
  birthday: "Birthday",
  email: "Email",
  extensionName: "Extension name",
  gender: "Gender",
  givenName: "Given name",
  middleName: "Middle name",
  studentId: "Student ID",
  surname: "Surname",
};

export const correctionTone = (status: string): StatusTone => {
  if (status === "approved") {
    return "success";
  }

  if (status === "rejected") {
    return "danger";
  }

  if (status === "pending" || status === "under_review") {
    return "attention";
  }

  return "neutral";
};

export const displayValue = (value: string | null | undefined) =>
  value === null || value === undefined || value.trim().length === 0
    ? "Not set"
    : value;

export const previewValue = (value: string | null | undefined, limit = 90) => {
  const text = displayValue(value);
  const compact = text.replaceAll(/\s+/gu, " ").trim();

  if (compact.length <= limit) {
    return compact;
  }

  return `${compact.slice(0, limit - 1)}…`;
};

export const formatBytes = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 KB";
  }

  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  const value = Math.round((bytes / (1024 * 1024)) * 10) / 10;

  return `${Number.isInteger(value) ? String(value) : value.toFixed(1)} MB`;
};

export const initialsOf = (givenName: string, surname: string) =>
  `${givenName.trim().charAt(0)}${surname.trim().charAt(0)}`.toUpperCase() ||
  "S";

export const onboardingStepLabel = (step: string) => {
  if (step === "school") {
    return "School details";
  }

  if (step === "personal") {
    return "Personal information";
  }

  if (step === "preferences") {
    return "Internship preferences";
  }

  return "Review and finish";
};
