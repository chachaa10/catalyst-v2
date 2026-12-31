import type { StatusTone } from "./types.ts";

const successStatuses = new Set([
  "accepted",
  "active",
  "approved",
  "completed",
  "enrolled",
  "passed",
  "published",
  "success",
  "verified",
]);

const dangerStatuses = new Set([
  "deactivated",
  "denied",
  "failed",
  "failure",
  "rejected",
  "revoked",
  "suspended",
]);

const attentionStatuses = new Set([
  "expired",
  "pending",
  "pending activation",
  "planned",
  "submitted",
  "under review",
]);

type StatusToneResolver = (status: string) => StatusTone;

export const toneForStatus: StatusToneResolver = (status) => {
  const normalized = status
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .toLowerCase()
    .trim();

  if (successStatuses.has(normalized)) {
    return "success";
  }

  if (dangerStatuses.has(normalized)) {
    return "danger";
  }

  if (attentionStatuses.has(normalized)) {
    return "attention";
  }

  if (normalized === "open") {
    return "active";
  }

  return "neutral";
};
