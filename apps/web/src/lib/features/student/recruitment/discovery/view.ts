import type {
  AllowanceFilter,
  ClosingFilter,
  DiscoveryCriteria,
  DiscoveryFacets,
  DiscoveryQuery,
  DiscoverySort,
  DiscoveryTab,
  EligibilityFilter,
  ScheduleFilter,
  ScheduleCategory,
} from "@catalyst-v2/core/internships";

import { formatStudentDate } from "#lib/features/student/format.ts";

export const postingTabOptions: readonly {
  label: string;
  value: DiscoveryTab;
}[] = [
  { label: "Recommended", value: "recommended" },
  { label: "All internships", value: "all" },
  { label: "Companies", value: "companies" },
];

export const sortOptions: readonly { label: string; value: DiscoverySort }[] = [
  { label: "Best match", value: "match" },
  { label: "Newest", value: "newest" },
  { label: "Closing soon", value: "closing" },
  { label: "Available slots", value: "slots" },
  { label: "Highest allowance", value: "allowance" },
];

export const allowanceOptions: readonly {
  label: string;
  value: AllowanceFilter;
}[] = [
  { label: "All allowances", value: "all" },
  { label: "Paid", value: "paid" },
  { label: "Unpaid", value: "unpaid" },
];

export const scheduleOptions: readonly {
  label: string;
  value: ScheduleFilter;
}[] = [
  { label: "Any schedule", value: "all" },
  { label: "Full day", value: "full_day" },
  { label: "Half day", value: "half_day" },
  { label: "Other schedule", value: "other" },
];

export const closingOptions: readonly {
  label: string;
  value: ClosingFilter;
}[] = [
  { label: "Any closing date", value: "any" },
  { label: "Within 7 days", value: "7" },
  { label: "Within 30 days", value: "30" },
  { label: "Within 90 days", value: "90" },
];

export const eligibilityOptions: readonly {
  label: string;
  value: EligibilityFilter;
}[] = [
  { label: "All internships", value: "all" },
  { label: "Eligible for me", value: "eligible" },
];

export const scheduleCategoryLabels: Record<ScheduleCategory, string> = {
  full_day: "Full day",
  half_day: "Half day",
  other: "Other schedule",
};

export const emptyCriteria: DiscoveryCriteria = {
  allowance: "all",
  closing: "any",
  eligibility: "all",
  industry: "all",
  location: "",
  program: "all",
  q: "",
  schedule: "all",
  skills: [],
  sort: "match",
  startFrom: "",
  startTo: "",
  tab: "all",
};

export interface BrowseLinkState {
  allowance?: AllowanceFilter | undefined;
  closing?: ClosingFilter | undefined;
  eligibility?: EligibilityFilter | undefined;
  industry?: string | undefined;
  location?: string | undefined;
  page?: number | undefined;
  posting?: string | null | undefined;
  program?: string | undefined;
  q?: string | undefined;
  savedSearch?: string | null | undefined;
  schedule?: ScheduleFilter | undefined;
  skills?: readonly string[] | undefined;
  sort?: DiscoverySort | undefined;
  startFrom?: string | undefined;
  startTo?: string | undefined;
  tab?: DiscoveryTab | null | undefined;
}

const setQueryValue = (
  params: URLSearchParams,
  key: string,
  value: string | null | undefined
) => {
  if (value !== undefined && value !== null) {
    params.set(key, value);
  }
};

const setNonEmptyQueryValue = (
  params: URLSearchParams,
  key: string,
  value: string | null | undefined
) => {
  if (value !== undefined && value !== null && value.length > 0) {
    params.set(key, value);
  }
};

const setTrimmedQueryValue = (
  params: URLSearchParams,
  key: string,
  value: string | undefined
) => {
  const trimmed = value?.trim();

  if (trimmed !== undefined && trimmed.length > 0) {
    params.set(key, trimmed);
  }
};

const setFilterQueryValue = (
  params: URLSearchParams,
  key: string,
  value: string | undefined
) => {
  if (value !== undefined && value !== "all" && value.length > 0) {
    params.set(key, value);
  }
};

const setNotDefaultQueryValue = <T extends string>(
  params: URLSearchParams,
  key: string,
  value: T | undefined,
  excluded: T
) => {
  if (value !== undefined && value !== excluded) {
    params.set(key, value);
  }
};

const appendSkillQueryValues = (
  params: URLSearchParams,
  skills: readonly string[] | undefined
) => {
  for (const skill of skills ?? []) {
    const trimmed = skill.trim();

    if (trimmed.length > 0) {
      params.append("skills", trimmed);
    }
  }
};

const setPageQueryValue = (
  params: URLSearchParams,
  page: number | undefined
) => {
  if (page !== undefined && page > 1) {
    params.set("page", String(page));
  }
};

export const buildPostingsQuery = (state: BrowseLinkState) => {
  const params = new URLSearchParams();

  setQueryValue(params, "tab", state.tab);
  setTrimmedQueryValue(params, "q", state.q);
  setTrimmedQueryValue(params, "location", state.location);
  setFilterQueryValue(params, "program", state.program);
  appendSkillQueryValues(params, state.skills);
  setFilterQueryValue(params, "industry", state.industry);
  setNotDefaultQueryValue(params, "allowance", state.allowance, "all");
  setNotDefaultQueryValue(params, "schedule", state.schedule, "all");
  setNotDefaultQueryValue(params, "closing", state.closing, "any");
  setNonEmptyQueryValue(params, "startFrom", state.startFrom);
  setNonEmptyQueryValue(params, "startTo", state.startTo);
  setNotDefaultQueryValue(params, "eligibility", state.eligibility, "all");
  setQueryValue(params, "sort", state.sort);
  setPageQueryValue(params, state.page);
  setNonEmptyQueryValue(params, "posting", state.posting);
  setNonEmptyQueryValue(params, "savedSearch", state.savedSearch);

  return params.toString();
};

export const buildPostingsHref = (state: BrowseLinkState) => {
  const query = buildPostingsQuery(state);

  return query.length > 0 ? `/student/postings?${query}` : "/student/postings";
};

export const buildPostingHref = (slug: string, returnQuery?: string) => {
  const base = `/student/postings/${encodeURIComponent(slug)}`;

  return returnQuery !== undefined && returnQuery.length > 0
    ? `${base}?from=${encodeURIComponent(returnQuery)}`
    : base;
};

export const buildCompanyHref = (slug: string) =>
  `/student/companies/${encodeURIComponent(slug)}`;

export const safeWebsiteHref = (value: string | null | undefined) => {
  if (value === null || value === undefined) {
    return null;
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return null;
  }

  const candidate = /^https?:\/\//iu.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  return /^https?:\/\/[^\s]+$/iu.test(candidate) ? candidate : null;
};

export const buildSavedSearchRerunHref = (
  criteria: DiscoveryCriteria,
  savedSearchKey: string | null = null
) =>
  buildPostingsHref({
    ...criteria,
    page: 1,
    posting: null,
    savedSearch: savedSearchKey,
  });

export const criteriaFromQuery = (
  query: DiscoveryQuery,
  tab: DiscoveryTab
) => ({
  allowance: query.allowance,
  closing: query.closing,
  eligibility: query.eligibility,
  industry: query.industry,
  location: query.location,
  program: query.program,
  q: query.q,
  schedule: query.schedule,
  skills: query.skills,
  sort: query.sort,
  startFrom: query.startFrom,
  startTo: query.startTo,
  tab,
});

export const criteriaLinkState = (
  criteria: DiscoveryCriteria,
  extras: {
    page?: number;
    posting?: string | null;
    savedSearch?: string | null;
  } = {}
) => ({
  ...criteria,
  ...extras,
});

export const activeSecondaryFilterCount = (criteria: DiscoveryCriteria) => {
  let count = 0;

  if (criteria.program !== "all" && criteria.program.length > 0) {
    count += 1;
  }

  count += criteria.skills.length;

  if (criteria.industry !== "all" && criteria.industry.length > 0) {
    count += 1;
  }

  if (criteria.allowance !== "all") {
    count += 1;
  }

  if (criteria.schedule !== "all") {
    count += 1;
  }

  if (criteria.closing !== "any") {
    count += 1;
  }

  if (criteria.startFrom.length > 0) {
    count += 1;
  }

  if (criteria.startTo.length > 0) {
    count += 1;
  }

  if (criteria.eligibility !== "all") {
    count += 1;
  }

  return count;
};

export const hasActiveSearch = (criteria: DiscoveryCriteria) =>
  criteria.q.trim().length > 0 || criteria.location.trim().length > 0;

const tabCriteriaSummary = (criteria: DiscoveryCriteria) =>
  criteria.tab === "recommended" ? "Recommended" : null;

const textCriteriaSummary = (label: string, value: string) => {
  const trimmed = value.trim();

  return trimmed.length > 0 ? `${label}: ${trimmed}` : null;
};

const programCriteriaSummary = (
  criteria: DiscoveryCriteria,
  facets: Pick<DiscoveryFacets, "programs"> | null
) => {
  if (criteria.program === "all" || criteria.program.length === 0) {
    return null;
  }

  const programLabel =
    facets?.programs
      .find((program) => program.slug === criteria.program)
      ?.label.split(" — ")[0] ?? criteria.program;

  return `Program: ${programLabel}`;
};

const skillsCriteriaSummary = (criteria: DiscoveryCriteria) =>
  criteria.skills.length > 0 ? `Skills: ${criteria.skills.join(", ")}` : null;

const industryCriteriaSummary = (criteria: DiscoveryCriteria) =>
  criteria.industry !== "all" && criteria.industry.length > 0
    ? `Industry: ${criteria.industry}`
    : null;

const allowanceCriteriaSummary = (criteria: DiscoveryCriteria) => {
  if (criteria.allowance === "paid") {
    return "Paid allowance";
  }

  if (criteria.allowance === "unpaid") {
    return "Unpaid";
  }

  return null;
};

const scheduleCriteriaSummary = (criteria: DiscoveryCriteria) => {
  if (criteria.schedule === "all") {
    return null;
  }

  const label =
    scheduleOptions.find((option) => option.value === criteria.schedule)
      ?.label ?? criteria.schedule;

  return `Schedule: ${label}`;
};

const closingCriteriaSummary = (criteria: DiscoveryCriteria) => {
  if (criteria.closing === "any") {
    return null;
  }

  const label =
    closingOptions.find((option) => option.value === criteria.closing)?.label ??
    criteria.closing;

  return `Closing: ${label}`;
};

const startFromCriteriaSummary = (criteria: DiscoveryCriteria) => {
  if (criteria.startFrom.length === 0) {
    return null;
  }

  return `Starts from: ${formatStudentDate(criteria.startFrom)}`;
};

const startToCriteriaSummary = (criteria: DiscoveryCriteria) => {
  if (criteria.startTo.length === 0) {
    return null;
  }

  return `Starts until: ${formatStudentDate(criteria.startTo)}`;
};

const eligibilityCriteriaSummary = (criteria: DiscoveryCriteria) =>
  criteria.eligibility === "eligible" ? "Eligible for me" : null;

const sortCriteriaSummary = (criteria: DiscoveryCriteria) => {
  if (criteria.sort === "match") {
    return null;
  }

  const label =
    sortOptions.find((option) => option.value === criteria.sort)?.label ??
    criteria.sort;

  return `Sort: ${label}`;
};

export const criteriaSummary = (
  criteria: DiscoveryCriteria,
  facets: Pick<DiscoveryFacets, "programs"> | null = null
) => {
  const parts: string[] = [];

  for (const part of [
    tabCriteriaSummary(criteria),
    textCriteriaSummary("Keywords", criteria.q),
    textCriteriaSummary("Location", criteria.location),
    programCriteriaSummary(criteria, facets),
    skillsCriteriaSummary(criteria),
    industryCriteriaSummary(criteria),
    allowanceCriteriaSummary(criteria),
    scheduleCriteriaSummary(criteria),
    closingCriteriaSummary(criteria),
    startFromCriteriaSummary(criteria),
    startToCriteriaSummary(criteria),
    eligibilityCriteriaSummary(criteria),
    sortCriteriaSummary(criteria),
  ]) {
    if (part !== null) {
      parts.push(part);
    }
  }

  return parts.length > 0 ? parts : ["All available internships"];
};

export const postingKeySkills = (
  required: readonly { name: string }[],
  preferred: readonly { name: string }[]
) => {
  const seen = new Set<string>();
  const names: string[] = [];

  for (const skill of [...required, ...preferred]) {
    const key = skill.name.toLowerCase();

    if (!seen.has(key)) {
      seen.add(key);
      names.push(skill.name);
    }
  }

  return names;
};

export const pageRangeLabel = (
  page: number,
  pageCount: number,
  total: number
) =>
  total === 0
    ? "No results"
    : `Page ${page} of ${Math.max(1, pageCount)} · ${total} ${total === 1 ? "result" : "results"}`;
