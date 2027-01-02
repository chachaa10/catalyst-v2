import {
  listPrograms,
  listSections,
  listTerms,
} from "@catalyst-v2/core/academics";
import type {
  ProgramRow,
  SectionRow,
  TermRow,
} from "@catalyst-v2/core/academics";

import type { SectionListRow as SectionFact } from "#lib/features/admin/sections-presentation.ts";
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

const sectionFactOf = (section: SectionRow) => {
  const fact: SectionFact = {
    archived: section.archivedAt !== null,
    code: section.code,
    courseCount: section.courseCount,
    id: section.id,
    programCode: section.programCode,
    programName: section.programName,
    studentCount: section.studentCount,
    termCode: section.termCode,
    termId: section.termId,
  };

  return fact;
};

const termOptionsOf = (terms: readonly TermRow[]) =>
  terms.map((term) => ({
    label: `${term.name} (${term.code})`,
    value: term.code,
  }));

const programOptionsOf = (programs: readonly ProgramRow[]) =>
  programs.map((program) => ({
    label: `${program.name} (${program.code})`,
    value: program.code,
  }));

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const search = paramOf(url, "search");
  const archiveParameter = paramOf(url, "status");
  const archive = archiveValues.has(archiveParameter) ? archiveParameter : "";
  const termCode = paramOf(url, "term");
  const programCode = paramOf(url, "program");

  const filter: Parameters<typeof listSections>[0] = {
    actor,
    programCode,
    search,
    termCode,
  };

  if (archive !== "") {
    filter.archive = archive;
  }

  const pageNumber = pageOf(url.searchParams.get("page"));
  const pageSize = sizeOf(url.searchParams.get("size"));

  const deferred = (async () => {
    const [result, termsResult, programsResult] = await Promise.all([
      runServerEffect(listSections(filter)),
      runServerEffect(listTerms({ actor, search: "", state: "" })),
      runServerEffect(listPrograms({ actor })),
    ]);

    const read: ReadResult<SectionFact[]> = result.ok
      ? { ok: true, value: result.value.map(sectionFactOf) }
      : readOf(result);

    const rows = read.ok ? read.value : [];

    const sliced = pageSlice(rows, pageNumber, pageSize);

    return {
      page: sliced,
      programOptions: programsResult.ok
        ? programOptionsOf(programsResult.value)
        : [],
      sections: read,
      termOptions: termsResult.ok ? termOptionsOf(termsResult.value) : [],
    };
  })();

  return {
    archive,
    programCode,
    search,
    termCode,
    deferred,
  };
}) satisfies PageServerLoad;
