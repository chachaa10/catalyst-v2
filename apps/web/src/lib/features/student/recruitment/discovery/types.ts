import type {
  CompanyDirectoryResult,
  CompanyProfileView,
  DiscoveryFacets,
  DiscoveryQuery,
  DiscoveryResult,
  SavedBookmarksResult,
  SavedSearchView,
} from "@catalyst-v2/core/internships";

import type { DiscoveredPostingView } from "#lib/features/student/recruitment/shared/application-copy.ts";

export interface SavedSearchListItem extends SavedSearchView {
  liveCount: number | null;
  rerunHref: string;
}

export interface ExplorePostingsData {
  kind: "postings";
  query: DiscoveryQuery;
  result: DiscoveryResult;
  selected: DiscoveredPostingView | null;
}

export interface ExploreCompaniesData {
  kind: "companies";
  query: DiscoveryQuery;
  result: CompanyDirectoryResult;
}

export interface ExploreErrorData {
  kind: "error";
  message: string;
  query: DiscoveryQuery;
}

export type ExplorePageData =
  | ExplorePostingsData
  | ExploreCompaniesData
  | ExploreErrorData;

export interface PostingDetailReadyData {
  kind: "ready";
  detailHref: string;
  posting: DiscoveredPostingView;
  returnHref: string;
}

export interface PostingDetailErrorData {
  kind: "error";
  message: string;
  returnHref: string;
}

export type PostingDetailData = PostingDetailReadyData | PostingDetailErrorData;

export interface CompanyProfileReadyData {
  kind: "ready";
  company: CompanyProfileView;
}

export interface CompanyProfileErrorData {
  kind: "error";
  message: string;
}

export type CompanyProfileData =
  | CompanyProfileReadyData
  | CompanyProfileErrorData;

export interface SavedPageData {
  bookmarks:
    | { ok: true; value: SavedBookmarksResult }
    | { ok: false; message: string };
  facets: DiscoveryFacets | null;
  searches:
    | { ok: true; value: SavedSearchListItem[] }
    | { ok: false; message: string };
}
