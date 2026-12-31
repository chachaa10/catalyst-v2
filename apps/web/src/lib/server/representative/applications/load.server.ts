import {
  applicationListQuerySchema,
  compareApplications,
  getApplication,
  getApplicationOfferContext,
  listApplications,
} from "@catalyst-v2/core/applications";
import { getPosting, listPostings } from "@catalyst-v2/core/internships";
import { error } from "@sveltejs/kit";
import { Option, Schema } from "effect";

import type {
  ApplicationComparePageData,
  ApplicationDetailPageData,
  ApplicationsPageData,
} from "#lib/features/applications/company/types.ts";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

const filtersFrom = (url: URL) => {
  const query = Option.getOrNull(
    Schema.decodeUnknownOption(applicationListQuerySchema)({
      branchId: url.searchParams.get("branchId") ?? undefined,
      outcome: url.searchParams.get("outcome") ?? undefined,
      postingId: url.searchParams.get("postingId") ?? undefined,
      read: url.searchParams.get("read") ?? undefined,
      search: url.searchParams.get("search") ?? "",
      status: url.searchParams.get("status") ?? undefined,
    })
  );

  return {
    branchId: query?.branchId ?? "",
    outcome: query?.outcome ?? "",
    postingId: query?.postingId ?? "",
    read: query?.read ?? "",
    search: query?.search ?? "",
    status: query?.status ?? "",
  } satisfies ApplicationsPageData["filters"];
};

const queryOf = (filters: ApplicationsPageData["filters"]) => ({
  actor: undefined,
  branchId: filters.branchId.length === 0 ? undefined : filters.branchId,
  outcome: filters.outcome === "" ? undefined : filters.outcome,
  postingId: filters.postingId.length === 0 ? undefined : filters.postingId,
  read: filters.read === "" ? undefined : filters.read,
  search: filters.search,
  status: filters.status === "" ? undefined : filters.status,
});

export const loadRepresentativeApplications = async (
  locals: App.Locals,
  url: URL
) => {
  const { account, actor } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const filters = filtersFrom(url);
  const baseQuery = queryOf(filters);

  const [applicationsResult, postingsResult, selectedPostingResult] =
    await Promise.all([
      runServerEffect(
        listApplications({
          actor,
          branchId: baseQuery.branchId,
          outcome: baseQuery.outcome,
          postingId: baseQuery.postingId,
          read: baseQuery.read,
          search: baseQuery.search,
          status: baseQuery.status,
        })
      ),
      runServerEffect(listPostings({ actor, scope: "mine", search: "" })),
      filters.postingId.length === 0
        ? Promise.resolve(null)
        : runServerEffect(getPosting({ actor, postingId: filters.postingId })),
    ]);

  if (!applicationsResult.ok) {
    const failure = diagnose(applicationsResult.error);

    if (failure.code === "FORBIDDEN") {
      error(403, failure.message);
    }

    error(failure.status ?? 500, failure.message);
  }

  if (!postingsResult.ok) {
    error(
      diagnose(postingsResult.error).status ?? 500,
      "Could not load postings."
    );
  }

  return {
    account,
    filters,
    items: applicationsResult.value,
    postings: postingsResult.value,
    selectedPosting:
      selectedPostingResult?.ok === true ? selectedPostingResult.value : null,
  } satisfies ApplicationsPageData;
};

export const loadRepresentativeApplicationDetail = async (
  locals: App.Locals,
  applicationId: string
) => {
  const { account, actor } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const [result, offerContextResult] = await Promise.all([
    runServerEffect(getApplication({ actor, applicationId })),
    runServerEffect(getApplicationOfferContext({ actor, applicationId })),
  ]);

  if (!result.ok) {
    const failure = diagnose(result.error);

    if (failure.code === "NOT_FOUND" || failure.code === "FORBIDDEN") {
      error(404, "Application not found.");
    }

    error(failure.status ?? 500, failure.message);
  }

  if (!offerContextResult.ok) {
    const failure = diagnose(offerContextResult.error);

    if (failure.code === "NOT_FOUND" || failure.code === "FORBIDDEN") {
      error(404, "Application not found.");
    }

    error(failure.status ?? 500, failure.message);
  }

  return {
    account,
    application: result.value,
    offerContext: offerContextResult.value,
  } satisfies ApplicationDetailPageData;
};

export const loadRepresentativeApplicationCompare = async (
  locals: App.Locals,
  url: URL
) => {
  const { account, actor } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const postingId = url.searchParams.get("postingId") ?? "";

  const ids = [
    ...url.searchParams.getAll("applicationId"),
    ...(url.searchParams.get("applications") ?? "").split(","),
  ].flatMap((value) => {
    const trimmed = value.trim();

    return trimmed.length === 0 ? [] : [trimmed];
  });

  const uniqueIds = [...new Set(ids)];

  const candidatesResult =
    postingId.length === 0
      ? null
      : await runServerEffect(
          listApplications({ actor, postingId, search: "" })
        );

  const candidates =
    candidatesResult?.ok === true ? candidatesResult.value : [];

  if (postingId.length === 0 || uniqueIds.length === 0) {
    return {
      account,
      applications: [],
      candidates,
      error:
        "Choose up to 3 candidates from one posting to compare their shared facts.",
      postingId,
      selectedIds: uniqueIds,
    } satisfies ApplicationComparePageData;
  }

  const result = await runServerEffect(
    compareApplications({
      actor,
      applicationIds: uniqueIds,
      postingId,
    })
  );

  if (!result.ok) {
    return {
      account,
      applications: [],
      candidates,
      error: diagnose(result.error).message,
      postingId,
      selectedIds: uniqueIds,
    } satisfies ApplicationComparePageData;
  }

  return {
    account,
    applications: result.value,
    candidates,
    error: null,
    postingId,
    selectedIds: uniqueIds,
  } satisfies ApplicationComparePageData;
};
