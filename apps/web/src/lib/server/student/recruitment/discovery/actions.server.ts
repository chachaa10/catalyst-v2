import {
  bookmarkToggleFormSchema,
  createSavedSearch,
  defaultDiscoveryCriteria,
  deleteSavedSearch,
  deleteSavedSearchFormSchema,
  listSavedSearches,
  removeBookmarkFormSchema,
  renameSavedSearch,
  renameSavedSearchFormSchema,
  saveSearchFormSchema,
  setPostingBookmark,
  updateSavedSearch,
  updateSavedSearchFormSchema,
} from "@catalyst-v2/core/internships";
import type {
  BookmarkMutationResult,
  DiscoveryCriteria,
} from "@catalyst-v2/core/internships";
import type { RequestEvent } from "@sveltejs/kit";
import { fail, redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { setStudentFlash } from "#lib/server/flash.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

const labels = {
  allowance: "allowance",
  closing: "closing date",
  eligibility: "eligibility",
  industry: "industry",
  location: "location",
  name: "search name",
  postingId: "posting",
  program: "program",
  q: "keywords",
  saved: "bookmark state",
  savedSearch: "saved search",
  schedule: "schedule",
  skills: "skills",
  sort: "sort",
  startFrom: "start date",
  startTo: "end date",
  tab: "tab",
} as const;

const formText = (formData: FormData, key: string, fallback = "") => {
  const value = formData.get(key);

  return value instanceof File || value === null ? fallback : value;
};

const hasControlCharacters = (value: string) => {
  for (const character of value) {
    const code = character.codePointAt(0);

    if (code !== undefined && (code < 0x20 || code === 0x7f)) {
      return true;
    }
  }

  return false;
};

const formSkills = (formData: FormData) => [
  ...new Set(
    formData
      .getAll("skills")
      .filter((value): value is string => typeof value === "string")
      .map((value) => value.trim())
      .filter((value) => value.length > 0)
  ),
];

const safeStudentPath = (value: string, fallback: string) => {
  const trimmed = value.trim();
  const queryIndex = trimmed.indexOf("?");
  const pathOnly = queryIndex === -1 ? trimmed : trimmed.slice(0, queryIndex);

  if (
    trimmed.startsWith("/student/") &&
    !trimmed.startsWith("//") &&
    !trimmed.includes("\\") &&
    !trimmed.includes("?/") &&
    !pathOnly.includes("//") &&
    !pathOnly
      .split("/")
      .some((segment) => segment === ".." || segment === ".") &&
    !/%2f|%5c/iu.test(pathOnly) &&
    !hasControlCharacters(trimmed)
  ) {
    return trimmed;
  }

  return fallback;
};

const criteriaText = (
  formData: FormData,
  key: string,
  fallbackValue: string | undefined,
  defaultValue: string
) => {
  const value = formText(formData, key);

  if (value.length > 0) {
    return value;
  }

  if (fallbackValue !== undefined && fallbackValue.length > 0) {
    return fallbackValue;
  }

  return defaultValue;
};

const criteriaCandidate = (
  formData: FormData,
  fallback?: DiscoveryCriteria
) => {
  const base = fallback ?? defaultDiscoveryCriteria;

  const tab = formData.has("tab")
    ? criteriaText(formData, "tab", base.tab, "all")
    : base.tab;

  return {
    allowance: criteriaText(formData, "allowance", base.allowance, "all"),
    closing: criteriaText(formData, "closing", base.closing, "any"),
    eligibility: criteriaText(formData, "eligibility", base.eligibility, "all"),
    industry: criteriaText(formData, "industry", base.industry, "all"),
    location: formData.has("location")
      ? formText(formData, "location")
      : base.location,
    program: criteriaText(formData, "program", base.program, "all"),
    q: formData.has("q") ? formText(formData, "q") : base.q,
    schedule: criteriaText(formData, "schedule", base.schedule, "all"),
    skills: formSkills(formData),
    sort: criteriaText(formData, "sort", base.sort, "match"),
    startFrom: formText(formData, "startFrom", base.startFrom),
    startTo: formText(formData, "startTo", base.startTo),
    tab,
  };
};

const decodeWith = async <A, I, Candidate extends object>(
  schema: Schema.Codec<A, I>,
  candidate: Candidate
) => {
  const result = await runServerEffect(
    Schema.decodeUnknownEffect(schema)(candidate)
  );

  if (!result.ok) {
    const failure = diagnose(result.error, labels);

    return {
      ok: false as const,
      response: fail(failure.status ?? 400, {
        error: failure.message,
        fieldErrors: failure.fieldErrors ?? {},
        values: candidate,
      }),
    };
  }

  return { ok: true as const, value: result.value };
};

const storedCriteriaFor = async (
  actor: Awaited<ReturnType<typeof requireStudent>>,
  savedSearch: string
) => {
  const result = await runServerEffect(listSavedSearches({ actor }));

  return result.ok
    ? result.value.find((search) => search.key === savedSearch)?.criteria
    : undefined;
};

const failureResponse = <Values>(cause: unknown, values: Values) => {
  const failure = diagnose(cause, labels);

  return fail(failure.status ?? 400, {
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
    values,
  });
};

const bookmarkFlashText = (result: BookmarkMutationResult) => {
  if (result.saved) {
    return result.title !== null && result.companyName !== null
      ? `Saved “${result.title}” at ${result.companyName}.`
      : "Saved this posting.";
  }

  if (result.title !== null && result.companyName !== null) {
    return `Removed bookmark for “${result.title}” at ${result.companyName}.`;
  }

  return "Removed an unavailable bookmark.";
};

type ActionInput = Pick<RequestEvent, "cookies" | "locals" | "request">;

export const toggleBookmarkAction = async ({
  locals,
  request,
}: Pick<ActionInput, "locals" | "request">) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();

  const candidate = {
    postingId: formText(formData, "postingId"),
    saved: formText(formData, "saved", "true") || "true",
  };

  const decoded = await decodeWith(bookmarkToggleFormSchema, candidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    setPostingBookmark({
      actor,
      postingId: decoded.value.postingId,
      saved: decoded.value.saved === "true",
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  return redirect(
    303,
    safeStudentPath(formText(formData, "returnTo"), "/student/postings")
  );
};

export const setBookmarkOnPostingAction = async ({
  cookies,
  locals,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();

  const candidate = {
    postingId: formText(formData, "postingId"),
    saved: formText(formData, "saved", "true") || "true",
  };

  const decoded = await decodeWith(bookmarkToggleFormSchema, candidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    setPostingBookmark({
      actor,
      postingId: decoded.value.postingId,
      saved: decoded.value.saved === "true",
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  const returnTo = formText(formData, "returnTo");

  const destination = safeStudentPath(
    returnTo,
    `/student/postings/${decoded.value.postingId}`
  );

  setStudentFlash(cookies, bookmarkFlashText(result.value));

  return redirect(303, destination);
};

const toCriteria = (value: {
  allowance: DiscoveryCriteria["allowance"];
  closing: DiscoveryCriteria["closing"];
  eligibility: DiscoveryCriteria["eligibility"];
  industry: string;
  location: string;
  program: string;
  q: string;
  schedule: DiscoveryCriteria["schedule"];
  skills: readonly string[];
  sort: DiscoveryCriteria["sort"];
  startFrom: string;
  startTo: string;
  tab: DiscoveryCriteria["tab"];
}) => ({
  allowance: value.allowance,
  closing: value.closing,
  eligibility: value.eligibility,
  industry: value.industry,
  location: value.location,
  program: value.program,
  q: value.q,
  schedule: value.schedule,
  skills: value.skills,
  sort: value.sort,
  startFrom: value.startFrom,
  startTo: value.startTo,
  tab: value.tab,
});

export const saveSearchAction = async ({
  cookies,
  locals,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();

  const candidate = {
    ...criteriaCandidate(formData),
    name: formText(formData, "name").trim(),
  };

  const decoded = await decodeWith(saveSearchFormSchema, candidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    createSavedSearch({
      actor,
      criteria: toCriteria(decoded.value),
      name: decoded.value.name,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  setStudentFlash(
    cookies,
    `Saved search “${result.value.name}” with your current filters. Rerun it from Saved.`
  );

  return redirect(303, "/student/saved");
};

export const updateSearchFromPostingsAction = async ({
  cookies,
  locals,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();
  const savedSearch = formText(formData, "savedSearch");

  const needsFallback =
    !formData.has("q") || !formData.has("location") || !formData.has("tab");

  const fallback = needsFallback
    ? await storedCriteriaFor(actor, savedSearch)
    : undefined;

  const candidate = {
    ...criteriaCandidate(formData, fallback),
    name: formText(formData, "name").trim(),
    savedSearch,
  };

  const decoded = await decodeWith(updateSavedSearchFormSchema, candidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    updateSavedSearch({
      actor,
      criteria: toCriteria(decoded.value),
      name: decoded.value.name,
      savedSearchId: decoded.value.savedSearch,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  setStudentFlash(
    cookies,
    `Updated saved search “${result.value.name}” with your current filters.`
  );

  return redirect(303, "/student/saved");
};

export const updateSavedSearchAction = async ({
  cookies,
  locals,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();
  const savedSearch = formText(formData, "savedSearch");

  const needsFallback =
    !formData.has("q") || !formData.has("location") || !formData.has("tab");

  const fallback = needsFallback
    ? await storedCriteriaFor(actor, savedSearch)
    : undefined;

  const candidate = {
    ...criteriaCandidate(formData, fallback),
    name: formText(formData, "name").trim(),
    savedSearch,
  };

  const decoded = await decodeWith(updateSavedSearchFormSchema, candidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    updateSavedSearch({
      actor,
      criteria: toCriteria(decoded.value),
      name: decoded.value.name,
      savedSearchId: decoded.value.savedSearch,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  setStudentFlash(
    cookies,
    `Updated saved search “${result.value.name}” with the new criteria.`
  );

  return redirect(303, "/student/saved");
};

export const renameSavedSearchAction = async ({
  cookies,
  locals,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();

  const candidate = {
    name: formText(formData, "name").trim(),
    savedSearch: formText(formData, "savedSearch"),
  };

  const decoded = await decodeWith(renameSavedSearchFormSchema, candidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    renameSavedSearch({
      actor,
      name: decoded.value.name,
      savedSearchId: decoded.value.savedSearch,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  setStudentFlash(
    cookies,
    `Renamed saved search from “${result.value.previousName}” to “${result.value.search.name}”.`
  );

  return redirect(303, "/student/saved");
};

export const deleteSavedSearchAction = async ({
  cookies,
  locals,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();

  const candidate = {
    savedSearch: formText(formData, "savedSearch"),
  };

  const decoded = await decodeWith(deleteSavedSearchFormSchema, candidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    deleteSavedSearch({
      actor,
      savedSearchId: decoded.value.savedSearch,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  setStudentFlash(cookies, `Deleted saved search “${result.value.name}”.`);

  return redirect(303, "/student/saved");
};

export const removeBookmarkAction = async ({
  cookies,
  locals,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();

  const candidate = {
    postingId: formText(formData, "postingId"),
  };

  const decoded = await decodeWith(removeBookmarkFormSchema, candidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    setPostingBookmark({
      actor,
      postingId: decoded.value.postingId,
      saved: false,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  setStudentFlash(cookies, bookmarkFlashText(result.value));

  return redirect(303, "/student/saved");
};
