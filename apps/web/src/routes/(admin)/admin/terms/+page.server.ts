import { listTermsPage } from "@catalyst-v2/core/academics";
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

  const filter: Parameters<typeof listTermsPage>[0] = {
    actor,
    page: pageOf(url.searchParams.get("page")),
    search,
    size: sizeOf(url.searchParams.get("size")),
    state,
  };

  if (archive !== "") {
    filter.archive = archive;
  }

  const pageNumber = filter.page;
  const pageSize = filter.size;

  const deferred = (async () => {
    const result = await runServerEffect(listTermsPage(filter));

    const paged = result.ok
      ? { ...result.value, rows: result.value.rows.map(termFactOf) }
      : pageSlice<TermFact>([], pageNumber, pageSize);

    const read: ReadResult<TermFact[]> = result.ok
      ? { ok: true, value: paged.rows }
      : readOf(result);

    return { page: paged, terms: read };
  })();

  return {
    archive,
    search,
    state,
    deferred,
  };
}) satisfies PageServerLoad;
