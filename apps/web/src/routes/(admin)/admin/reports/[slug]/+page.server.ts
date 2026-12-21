import { listPrograms, listTerms } from "@catalyst-v2/core/academics";
import {
  readReport,
  reportFilterSearchParams,
} from "@catalyst-v2/core/reporting";
import type { ReportFilter } from "@catalyst-v2/core/reporting";

import {
  pageOf,
  pageSlice,
  paramOf,
  readOf,
  sizeOf,
} from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, params, url }) => {
  const { actor } = await parent();

  const [programsResult, termsResult] = await Promise.all([
    runServerEffect(listPrograms({ actor })),
    runServerEffect(listTerms({ actor, search: "", state: "all" })),
  ]);

  const programs = programsResult.ok ? programsResult.value : [];

  const terms = termsResult.ok ? termsResult.value : [];

  const termParameter = paramOf(url, "term");

  const programParameter = paramOf(url, "program");

  const term = terms.some((row) => row.id === termParameter)
    ? termParameter
    : "";

  const program = programs.some((row) => row.id === programParameter)
    ? programParameter
    : "";

  const status = paramOf(url, "status");

  const from = paramOf(url, "from");

  const to = paramOf(url, "to");

  const adviser = paramOf(url, "adviser");

  const company = paramOf(url, "company");

  const sectionCourse = paramOf(url, "sectionCourse");

  const companyManager = paramOf(url, "company_manager");

  const filter: ReportFilter = {
    adviserId: adviser || null,
    company_managerId: companyManager || null,
    companyId: company || null,
    from: from || null,
    programId: program || null,
    sectionCourseId: sectionCourse || null,
    status: status || null,
    termId: term || null,
    to: to || null,
  };

  const result = await runServerEffect(
    readReport({ actor, filter, slug: params.slug })
  );

  const read = readOf(result);

  const rows = result.ok ? result.value.rows : [];

  const sliced = pageSlice(
    rows,
    pageOf(url.searchParams.get("page")),
    sizeOf(url.searchParams.get("size"))
  );

  return {
    adviser,
    company,
    company_manager: companyManager,
    definition: result.ok ? result.value.definition : null,
    errorMessage: read.ok ? "" : read.message,
    exportQuery: reportFilterSearchParams(filter),
    from,
    kind: result.ok ? result.value.kind : "",
    ok: result.ok,
    page: sliced,
    program,
    programs: programs.map((row) => ({
      label: `${row.code} · ${row.name}`,
      value: row.id,
    })),
    rowCount: result.ok ? result.value.rowCount : 0,
    sectionCourse,
    status,
    term,
    terms: terms.map((row) => ({
      label: `${row.code} · ${row.name}`,
      value: row.id,
    })),
    to,
    updatedAt: result.ok ? result.value.updatedAt : null,
  };
}) satisfies PageServerLoad;
