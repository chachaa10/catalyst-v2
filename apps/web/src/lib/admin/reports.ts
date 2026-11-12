export interface ReportColumn {
  key: string;
  label: string;
}

export interface ReportDefinition {
  columns: ReportColumn[];
  slug: string;
  statuses: string[];
  title: string;
}

export const reports: ReportDefinition[] = [
  {
    columns: [
      { key: "studentCode", label: "Student" },
      { key: "companyName", label: "Company" },
      { key: "startsAt", label: "Start" },
      { key: "endsAt", label: "End" },
      { key: "status", label: "Status" },
    ],
    slug: "placements",
    statuses: ["active", "completed", "ended"],
    title: "Placements",
  },
  {
    columns: [
      { key: "name", label: "Company" },
      { key: "industry", label: "Industry" },
      { key: "members", label: "Members" },
      { key: "activePlacements", label: "Active placements" },
      { key: "status", label: "Status" },
    ],
    slug: "companies",
    statuses: ["pending", "approved", "rejected", "suspended"],
    title: "Companies",
  },
  {
    columns: [
      { key: "companyName", label: "Company" },
      { key: "startsAt", label: "Start" },
      { key: "endsAt", label: "End" },
      { key: "status", label: "Status" },
    ],
    slug: "moas",
    statuses: ["pending", "active", "expired", "rejected"],
    title: "MOAs",
  },
  {
    columns: [
      { key: "companyName", label: "Company" },
      { key: "programCode", label: "Program" },
      { key: "termCode", label: "Term" },
      { key: "status", label: "Status" },
    ],
    slug: "verification",
    statuses: ["draft", "submitted", "approved", "rejected"],
    title: "Verification cases",
  },
  {
    columns: [
      { key: "code", label: "Section" },
      { key: "programName", label: "Program" },
      { key: "termCode", label: "Term" },
      { key: "courseCount", label: "Courses" },
      { key: "studentCount", label: "Students" },
    ],
    slug: "sections",
    statuses: [],
    title: "Sections",
  },
];

export const findReport = (slug: string): ReportDefinition | undefined =>
  reports.find((report) => report.slug === slug);

const escapeCsv = (value: unknown): string => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/u.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export const toCsv = (
  columns: ReportColumn[],
  rows: Record<string, unknown>[]
): string => {
  const head = columns.map((column) => escapeCsv(column.label)).join(",");
  const lines = rows.map((row) =>
    columns.map((column) => escapeCsv(row[column.key])).join(",")
  );
  return [head, ...lines].join("\n");
};
