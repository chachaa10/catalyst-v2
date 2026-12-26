import type {
  ClosingFilter,
  CompanyDirectoryQuery,
  DiscoveryQuery,
  DiscoverySort,
  AllowanceFilter,
  EligibilityFilter,
} from "@catalyst-v2/core/internships";
import {
  discoveryQuerySchema,
  discoveryTabs,
} from "@catalyst-v2/core/internships";
import { Option, Schema } from "effect";

import { buildPostingsHref } from "#lib/features/student/recruitment/discovery/view.ts";

const sorts: readonly DiscoverySort[] = ["match", "newest", "closing", "slots"];

const allowances: readonly AllowanceFilter[] = ["all", "paid", "unpaid"];

const closings: readonly ClosingFilter[] = ["any", "7", "30", "90"];
const eligibilities: readonly EligibilityFilter[] = ["all", "eligible"];

const pick = <T extends string>(
  value: string | null,
  allowed: readonly T[],
  fallback: T
) => allowed.find((candidate) => candidate === value) ?? fallback;

const textParam = (params: URLSearchParams, key: string, max: number) => {
  const value = params.get(key);

  return value === null ? "" : value.trim().slice(0, max);
};

const pageParam = (params: URLSearchParams) => {
  const raw = params.get("page");
  const parsed = raw === null ? 1 : Number(raw);

  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
};

const nullableTextParam = (
  params: URLSearchParams,
  key: string,
  max: number
) => {
  const value = textParam(params, key, max);

  return value.length > 0 ? value : null;
};

export const parseDiscoveryQueryParams = (params: URLSearchParams) => {
  const tabRaw = params.get("tab");
  const tab = discoveryTabs.find((candidate) => candidate === tabRaw) ?? null;

  const skills = [
    ...new Set(
      params
        .getAll("skills")
        .map((skill) => skill.trim().slice(0, 120))
        .filter((skill) => skill.length > 0)
    ),
  ].slice(0, 20);

  const candidate: DiscoveryQuery = {
    allowance: pick(params.get("allowance"), allowances, "all"),
    closing: pick(params.get("closing"), closings, "any"),
    eligibility: pick(params.get("eligibility"), eligibilities, "all"),
    industry: textParam(params, "industry", 120) || "all",
    location: textParam(params, "location", 160),
    page: pageParam(params),
    posting: nullableTextParam(params, "posting", 160),
    program: textParam(params, "program", 160) || "all",
    q: textParam(params, "q", 160),
    savedSearch: nullableTextParam(params, "savedSearch", 100),
    schedule: "all",
    skills,
    sort: pick(params.get("sort"), sorts, "match"),
    startFrom: "",
    startTo: "",
    tab,
  };

  const decoded = Schema.decodeOption(discoveryQuerySchema)(candidate);

  if (Option.isSome(decoded)) {
    return decoded.value;
  }

  return candidate;
};

export const parseDiscoveryQuery = (url: URL) =>
  parseDiscoveryQueryParams(url.searchParams);

export const parseCompanyDirectoryQuery = (url: URL) => {
  const query = parseDiscoveryQuery(url);

  return {
    industry: query.industry,
    location: query.location,
    page: query.page,
    q: query.q,
  } satisfies CompanyDirectoryQuery;
};

export const parseReturnQuery = (value: string | null) => {
  if (value === null || value.trim().length === 0) {
    return null;
  }

  const normalized = value.trim().replace(/^\?/u, "");

  return parseDiscoveryQueryParams(new URLSearchParams(normalized));
};

export const returnHrefFrom = (value: string | null) => {
  const query = parseReturnQuery(value);

  if (query === null) {
    return "/student/postings";
  }

  return buildPostingsHref({
    allowance: query.allowance,
    closing: query.closing,
    eligibility: query.eligibility,
    industry: query.industry,
    location: query.location,
    page: query.page,
    posting: query.posting,
    program: query.program,
    q: query.q,
    savedSearch: query.savedSearch,
    schedule: query.schedule,
    skills: query.skills,
    sort: query.sort,
    startFrom: query.startFrom,
    startTo: query.startTo,
    tab: query.tab ?? "all",
  });
};
