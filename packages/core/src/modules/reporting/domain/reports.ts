export const reportSlugs = [
  "student-progress",
  "company-engagement",
  "adviser-workload",
  "accreditation-compliance",
  "admin-global",
] as const;

export type ReportSlug = (typeof reportSlugs)[number];

export const reportFilterKeys = [
  "term",
  "program",
  "sectionCourse",
  "company",
  "adviser",
  "auditor",
  "status",
  "from",
  "to",
] as const;

export type ReportFilterKey = (typeof reportFilterKeys)[number];

export interface ReportColumn {
  key: string;
  label: string;

  format?: "date" | "datetime" | "integer" | "text";

  quoted?: boolean;
}

export interface ReportDefinition {
  columns: ReportColumn[];
  description: string;
  filters: ReportFilterKey[];
  hasRows: boolean;
  slug: ReportSlug;
  title: string;
}

export const reportExportRowLimit = 50_000;

export const reportDefinitions: readonly ReportDefinition[] = [
  {
    columns: [
      { key: "studentId", label: "Student ID", quoted: true },
      { key: "studentName", label: "Name" },
      { key: "program", label: "Program" },
      { key: "sectionCourse", label: "Section course" },
      { key: "company", label: "Company" },
      { key: "startsAt", label: "Start", format: "date" },
      { key: "endsAt", label: "End", format: "date" },
      { key: "approvedHours", label: "Approved hours", format: "integer" },
      { key: "courseHours", label: "Course hours", format: "integer" },
      { key: "remainingHours", label: "Remaining hours", format: "integer" },
      { key: "evaluationSummary", label: "Evaluation" },
      { key: "completionStatus", label: "Completion" },
    ],
    description: "The hours each student holds and the hours that remain.",
    filters: ["term", "program", "sectionCourse", "company", "status"],
    hasRows: true,
    slug: "student-progress",
    title: "Student progress",
  },
  {
    columns: [
      { key: "company", label: "Company" },
      { key: "accreditationStatus", label: "Accreditation" },
      { key: "moaEndsAt", label: "MOA end", format: "date" },
      { key: "activePostings", label: "Active postings", format: "integer" },
      { key: "applications", label: "Applications", format: "integer" },
      { key: "offers", label: "Offers", format: "integer" },
      { key: "placements", label: "Placements", format: "integer" },
      {
        key: "completedStudents",
        label: "Completed students",
        format: "integer",
      },
    ],
    description: "The students each company hosts and the interest it gets.",
    filters: ["term", "program", "company", "status", "to"],
    hasRows: true,
    slug: "company-engagement",
    title: "Company engagement",
  },
  {
    columns: [
      { key: "adviser", label: "Adviser" },
      { key: "sectionCourse", label: "Section course" },
      { key: "students", label: "Students", format: "integer" },
      { key: "pendingReports", label: "Pending reports", format: "integer" },
      {
        key: "oldestPendingReport",
        label: "Oldest pending report",
        format: "date",
      },
      {
        key: "pendingEvaluations",
        label: "Pending evaluations",
        format: "integer",
      },
      {
        key: "completedPlacements",
        label: "Completed placements",
        format: "integer",
      },
    ],
    description: "The queue each adviser holds and the oldest item in it.",
    filters: ["term", "adviser", "sectionCourse"],
    hasRows: true,
    slug: "adviser-workload",
    title: "Adviser workload",
  },
  {
    columns: [
      { key: "company", label: "Company" },
      { key: "program", label: "Program" },
      { key: "term", label: "Term" },
      { key: "caseStatus", label: "Case status" },
      { key: "auditor", label: "Auditor" },
      { key: "moaEndsAt", label: "MOA end", format: "date" },
      {
        key: "accreditationEndsAt",
        label: "Accreditation end",
        format: "date",
      },
      { key: "postingCount", label: "Postings", format: "integer" },
    ],
    description: "The companies with a valid accreditation for one term.",
    filters: ["term", "program", "status", "auditor", "to"],
    hasRows: true,
    slug: "accreditation-compliance",
    title: "Accreditation and compliance",
  },
  {
    columns: [
      { key: "section", label: "Section" },
      { key: "label", label: "Item" },
      { key: "value", label: "Value", format: "integer" },
    ],
    description: "The state of the term, the counts, and the open overrides.",
    filters: ["term", "program"],
    hasRows: false,
    slug: "admin-global",
    title: "Admin global",
  },
];

export const findReportDefinition = (slug: string) =>
  reportDefinitions.find((report) => report.slug === slug);

export const isReportSlug = (value: string): value is ReportSlug =>
  reportSlugs.some((slug) => slug === value);

export interface ReportFilter {
  adviserId?: string | null;

  allTerms?: boolean;
  auditorId?: string | null;
  companyId?: string | null;

  from?: string | null;
  programId?: string | null;
  sectionCourseId?: string | null;
  status?: string | null;
  termId?: string | null;

  to?: string | null;
}

export const reportFilterSearchParams = (filter: ReportFilter) => {
  const params = new URLSearchParams();

  const add = (key: string, value: string | null | undefined) => {
    if (value !== null && value !== undefined && value !== "") {
      params.set(key, value);
    }
  };

  add("allTerms", filter.allTerms === true ? "1" : null);
  add("term", filter.termId);
  add("program", filter.programId);
  add("sectionCourse", filter.sectionCourseId);
  add("company", filter.companyId);
  add("adviser", filter.adviserId);
  add("auditor", filter.auditorId);
  add("status", filter.status);
  add("from", filter.from);
  add("to", filter.to);

  return params.toString();
};

export const reportFileName = (slug: ReportSlug, now: Date) =>
  `${slug}-${now.toISOString().slice(0, 10)}.csv`;

export interface ReportPage<Row> {
  rowCount: number;
  rows: Row[];
  updatedAt: string | null;
}

export interface ReportSummary {
  rowCount: number;
  slug: ReportSlug;
  title: string;
  updatedAt: string | null;
}
