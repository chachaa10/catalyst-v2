import type {
  AnnouncementAvailability,
  AnnouncementFilterAudience,
} from "./types.ts";

export const announcementAudienceLabel = (
  audience: AnnouncementFilterAudience
) => (audience === "adviser" ? "My adviser" : "School");

export const announcementAuthorRoleLabel = (role: string) => {
  if (role === "adviser") {
    return "OJT adviser";
  }

  if (role === "admin") {
    return "School office";
  }

  return "School";
};

export const announcementAvailabilityLabel = (
  availability: AnnouncementAvailability
) => {
  if (availability === "archived") {
    return "Archived";
  }

  if (availability === "expired") {
    return "Expired";
  }

  return "Active";
};

export const formatFileSize = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "Size not set";
  }

  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }

  const kilobytes = bytes / 1024;

  if (kilobytes < 1024) {
    return `${kilobytes >= 100 ? Math.round(kilobytes) : kilobytes.toFixed(1)} KB`;
  }

  const megabytes = kilobytes / 1024;

  return `${megabytes.toFixed(1)} MB`;
};
