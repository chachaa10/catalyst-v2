import {
  formatStudentDate,
  formatStudentMinutes,
} from "#lib/features/student/format.ts";

export const reportStatusLabel = (status: string) => {
  if (status === "approved") {
    return "Approved";
  }

  if (status === "draft") {
    return "Draft";
  }

  if (status === "needs_revision") {
    return "Needs revision";
  }

  if (status === "rejected") {
    return "Rejected";
  }

  if (status === "submitted") {
    return "Submitted";
  }

  return "Not started";
};

export const timeStatusLabel = (status: string) => {
  if (status === "approved") {
    return "Approved";
  }

  if (status === "draft") {
    return "Draft";
  }

  if (status === "needs_revision") {
    return "Needs revision";
  }

  if (status === "rejected") {
    return "Rejected";
  }

  if (status === "submitted") {
    return "Submitted";
  }

  if (status === "voided") {
    return "Voided";
  }

  return status;
};

export const reportStatusTone = (status: string) => {
  if (status === "approved") {
    return "success";
  }

  if (status === "submitted") {
    return "active";
  }

  if (status === "needs_revision") {
    return "attention";
  }

  if (status === "rejected") {
    return "danger";
  }

  return "neutral";
};

export const timeStatusTone = (status: string) => {
  if (status === "approved") {
    return "success";
  }

  if (status === "submitted") {
    return "active";
  }

  if (status === "needs_revision") {
    return "attention";
  }

  if (status === "rejected" || status === "voided") {
    return "danger";
  }

  return "neutral";
};

export const historyEventLabel = (action: string) => {
  if (action === "weekly_report.draft") {
    return "Draft generated";
  }

  if (action === "weekly_report.draft_save") {
    return "Draft saved";
  }

  if (action === "weekly_report.record") {
    return "Approved for credit";
  }

  if (
    action === "weekly_report.reject" ||
    action === "weekly_report.rejected"
  ) {
    return "Rejected";
  }

  if (action === "weekly_report.return") {
    return "Returned for revision";
  }

  if (action === "weekly_report.submit") {
    return "Signed report submitted";
  }

  return action;
};

export const formatWeekRange = (weekStart: string, weekEnd: string) =>
  `${formatStudentDate(weekStart)} – ${formatStudentDate(weekEnd)}`;

export const minuteLabel = formatStudentMinutes;

const weekdayFormat = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
  weekday: "long",
});

export const dayLabel = (date: string) => {
  const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);

  return weekdayFormat.format(new Date(Date.UTC(year, month - 1, day)));
};

export const weekHref = (weekStart: string) => `/student/war/${weekStart}`;

export const printHref = (weekStart: string) =>
  `/student/war/${weekStart}/print`;

export const timeHref = (weekStart: string, date: string) =>
  `/student/time-records?week=${encodeURIComponent(weekStart)}&date=${encodeURIComponent(date)}`;

export const fileSizeLabel = (bytes: number) => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const statusOrder = [
  "approved",
  "submitted",
  "needs_revision",
  "rejected",
  "draft",
] as const;

export const timeRecordSummary = (
  statusCounts: Readonly<Record<string, number>>,
  totalMinutes: number,
  hasTimeRecords: boolean
) => {
  if (!hasTimeRecords) {
    return "No time records";
  }

  const parts = statusOrder.flatMap((status) => {
    const count = statusCounts[status] ?? 0;

    return count > 0
      ? [`${count} ${timeStatusLabel(status).toLowerCase()}`]
      : [];
  });

  return `${minuteLabel(totalMinutes)} · ${parts.join(", ")}`;
};

export const weekActionLabel = (input: {
  hasTimeRecords: boolean;
  reportStatus: string | null;
}) => {
  if (input.reportStatus === "draft") {
    return "Resume draft";
  }

  if (
    input.reportStatus === "needs_revision" ||
    input.reportStatus === "rejected"
  ) {
    return "Revise report";
  }

  if (input.reportStatus === "submitted" || input.reportStatus === "approved") {
    return "View report";
  }

  return input.hasTimeRecords ? "Start report" : "Open week";
};
