/**
 * The five reports from the reporting design (R-01 to R-05).
 * The column list is fixed. The screen and the CSV read the same list.
 */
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
  /** The row key. It is also the CSV key. */
  key: string;
  label: string;
  /** A date prints as ISO 8601 in the CSV. */
  format?: "date" | "datetime" | "integer" | "text";
  /** A text field that always carries quotes in the CSV. */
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

/** The export cap from the reporting design. Above it the screen emails a link. */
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

export const findReportDefinition = (
  slug: string
): ReportDefinition | undefined =>
  reportDefinitions.find((report) => report.slug === slug);

export const isReportSlug = (value: string): value is ReportSlug =>
  (reportSlugs as readonly string[]).includes(value);

export interface ReportFilter {
  adviserId?: string | null;
  /** True reads every term. False or absent reads the active term. */
  allTerms?: boolean;
  auditorId?: string | null;
  companyId?: string | null;
  /** The start of the range, on or after. */
  from?: string | null;
  programId?: string | null;
  sectionCourseId?: string | null;
  status?: string | null;
  termId?: string | null;
  /** The end of the range, on or before. */
  to?: string | null;
}

/** A filter change reloads the report and stays in the URL. */
export const reportFilterSearchParams = (filter: ReportFilter): string => {
  const params = new URLSearchParams();
  const add = (key: string, value: string | null | undefined) => {
    if (value) {
      params.set(key, value);
    }
  };
  add("allTerms", filter.allTerms ? "1" : null);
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

export const reportFileName = (slug: ReportSlug, now: Date): string =>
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
