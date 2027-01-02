import { listTerms } from "@catalyst-v2/core/academics";
import type { TermRow } from "@catalyst-v2/core/academics";

import type { TermListRow as TermFact } from "#lib/features/admin/terms-presentation.ts";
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

  const pageNumber = pageOf(url.searchParams.get("page"));
  const pageSize = sizeOf(url.searchParams.get("size"));

  const deferred = (async () => {
    const result = await runServerEffect(listTerms(filter));

    const read: ReadResult<TermFact[]> = result.ok
      ? { ok: true, value: result.value.map(termFactOf) }
      : readOf(result);

    const rows = read.ok ? read.value : [];

    const sliced = pageSlice(rows, pageNumber, pageSize);

    return { page: sliced, terms: read };
  })();

  return {
    archive,
    search,
    state,
    deferred,
  };
}) satisfies PageServerLoad;
