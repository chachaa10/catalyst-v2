export const studentNoticeViews = ["all", "unread"] as const;

export type StudentNoticeView = (typeof studentNoticeViews)[number];

export const studentNoticeCategoryDefinitions = [
  { key: "account", label: "Account" },
  { key: "applications", label: "Applications" },
  { key: "external-internship", label: "External internship" },
  { key: "placement", label: "Placement" },
  { key: "requirements", label: "Requirements" },
  { key: "attendance", label: "Attendance" },
  { key: "weekly-reports", label: "Weekly reports" },
  { key: "completion", label: "Completion" },
  { key: "messages", label: "Messages" },
  { key: "announcements", label: "Announcements" },
  { key: "support", label: "Support" },
] as const;

export type StudentNoticeCategoryKey =
  (typeof studentNoticeCategoryDefinitions)[number]["key"];

export const studentNoticeCategoryKeys = studentNoticeCategoryDefinitions.map(
  (category) => category.key
);

export const isStudentNoticeView = (
  value: string | null | undefined
): value is StudentNoticeView => value === "all" || value === "unread";

export const isStudentNoticeCategoryKey = (
  value: string | null | undefined
): value is StudentNoticeCategoryKey =>
  studentNoticeCategoryKeys.some((key) => key === value);

export const studentNoticeCategoryLabel = (
  key: StudentNoticeCategoryKey
) =>
  studentNoticeCategoryDefinitions.find((category) => category.key === key)
    ?.label ?? "Support";

export const studentNoticeCategoryForType = (
  notificationType: string
): StudentNoticeCategoryKey => {
  switch (notificationType) {
    case "account_activation":
    case "correction_request":
      return "account";
    case "application":
    case "offer":
      return "applications";
    case "external_placement":
      return "external-internship";
    case "deployment":
    case "termination":
      return "placement";
    case "document_review":
    case "deadline":
      return "requirements";
    case "time_record_review":
      return "attendance";
    case "weekly_report_review":
      return "weekly-reports";
    case "completion":
      return "completion";
    case "new_message":
      return "messages";
    case "announcement":
      return "announcements";
    case "company_verification":
    case "company_suspension":
    case "employer_claim":
    case "posting_review":
    case "support":
    default:
      return "support";
  }
};

export interface StudentNotificationRecord {
  readonly body: string;
  readonly createdAt: string;
  readonly id: string;
  readonly isRead: boolean;
  readonly notificationType: string;
  readonly readAt: string | null;
  readonly subjectSlug: string | null;
  readonly subjectType: string | null;
  readonly title: string;
}

export interface StudentNoticeItemView {
  readonly body: string;
  readonly categoryKey: StudentNoticeCategoryKey;
  readonly categoryLabel: string;
  readonly createdAt: string;
  readonly id: string;
  readonly isRead: boolean;
  readonly notificationType: string;
  readonly readAt: string | null;
  readonly recordAvailable: boolean;
  readonly recordHref: string | null;
  readonly subjectSlug: string | null;
  readonly subjectType: string | null;
  readonly title: string;
}

export interface StudentNoticeListView {
  readonly items: StudentNoticeItemView[];
  readonly unreadCount: number;
}

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/u;

const isValidDateOnly = (value: string) => {
  if (!dateOnlyPattern.test(value)) {
    return false;
  }

  const [year = 0, month = 0, day = 0] = value.split("-").map(Number);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

export const normalizeNoticeDate = (value: string | null | undefined) => {
  const trimmed = value?.trim() ?? "";

  return isValidDateOnly(trimmed) ? trimmed : null;
};

export const noticeDateBounds = (
  from: string | null,
  to: string | null
): { readonly from: Date | null; readonly to: Date | null } => {
  const normalizedFrom = normalizeNoticeDate(from);
  const normalizedTo = normalizeNoticeDate(to);

  return {
    from:
      normalizedFrom === null
        ? null
        : new Date(`${normalizedFrom}T00:00:00+08:00`),
    to:
      normalizedTo === null
        ? null
        : new Date(`${normalizedTo}T23:59:59.999+08:00`),
  };
};

export const studentNoticeMatchesSearch = (
  record: StudentNotificationRecord,
  search: string
) => {
  const needle = search.trim().toLowerCase();

  if (needle.length === 0) {
    return true;
  }

  return [
    record.title,
    record.body,
    record.subjectType ?? "",
    record.subjectSlug ?? "",
  ]
    .join(" ")
    .toLowerCase()
    .includes(needle);
};

export const normalizeNoticeSubjectType = (value: string | null) =>
  value?.trim().toLowerCase() ?? "";

export const studentNoticeRecordPath = (
  subjectType: string | null,
  subjectSlug: string
) => {
  switch (normalizeNoticeSubjectType(subjectType)) {
    case "placement": {
      return "/student/placement";
    }

    case "weekly_report": {
      return "/student/war";
    }

    case "external_placement":
    case "external_placement_request": {
      return `/student/external/${subjectSlug}`;
    }

    case "company_complaint": {
      return `/student/concerns/${subjectSlug}`;
    }

    case "account_correction":
    case "account_correction_request": {
      return "/student/requests";
    }

    case "announcement": {
      return `/student/announcements/${subjectSlug}`;
    }

    case "application":
    case "internship_application": {
      return `/student/applications/${subjectSlug}`;
    }

    case "offer": {
      return `/student/offers/${subjectSlug}`;
    }

    case "requirement":
    case "document_submission": {
      return "/student/requirements";
    }

    case "privacy_request": {
      return "/student/data-requests";
    }

    case "placement_request": {
      return "/student/requests";
    }

    case "time_record": {
      return "/student/time-records";
    }

    default: {
      return null;
    }
  }
};
