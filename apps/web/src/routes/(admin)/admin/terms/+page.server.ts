import { listTerms } from "@catalyst-v2/core/academics";
import type { TermRow } from "@catalyst-v2/core/academics";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import {
  pageOf,
  pageSlice,
  paramOf,
  readOf,
  sizeOf,
} from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

interface TermFact {
  archived: boolean;
  code: string;
  courseCount: number;
  endsAt: string;
  id: string;
  name: string;
  sectionCount: number;
  startsAt: string;
  state: string;
  studentCount: number;
}

const archiveValues = new Set(["", "archived", "all"]);
const stateValues = new Set(["", "planned", "active", "closed"]);

const termFactOf = (term: TermRow) => {
  const fact: TermFact = {
    archived: term.archivedAt !== null,
    code: term.code,
    courseCount: term.courseCount,
    endsAt: term.endsAt.toISOString(),
    id: term.id,
    name: term.name,
    sectionCount: term.sectionCount,
    startsAt: term.startsAt.toISOString(),
    state: term.state,
    studentCount: term.studentCount,
  };

  return fact;
};

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const search = paramOf(url, "search");
  const archiveParameter = paramOf(url, "status");
  const archive = archiveValues.has(archiveParameter) ? archiveParameter : "";
  const stateParameter = paramOf(url, "state");
  const state = stateValues.has(stateParameter) ? stateParameter : "";

  const filter: Parameters<typeof listTerms>[0] = {
    actor,
    search,
    state,
  };

  if (archive !== "") {
    filter.archive = archive;
  }

  const result = await runServerEffect(listTerms(filter));

  const read: ReadResult<TermFact[]> = result.ok
    ? { ok: true, value: result.value.map(termFactOf) }
    : readOf(result);

  const rows = read.ok ? read.value : [];

  const sliced = pageSlice(
    rows,
    pageOf(url.searchParams.get("page")),
    sizeOf(url.searchParams.get("size"))
  );

  return {
    archive,
    page: sliced,
    search,
    state,
    terms: read,
  };
}) satisfies PageServerLoad;
