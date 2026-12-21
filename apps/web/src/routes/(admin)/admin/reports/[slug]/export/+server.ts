import { listPrograms, listTerms } from "@catalyst-v2/core/academics";
import { exportReport } from "@catalyst-v2/core/reporting";
import type { ReportFilter } from "@catalyst-v2/core/reporting";
import { error } from "@sveltejs/kit";

import { csvResponse, paramOf } from "#lib/server/admin-load.server.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, request, url }) => {
  const { actor } = await requireAdmin(request.headers);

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

  const filter: ReportFilter = {
    adviserId: paramOf(url, "adviser") || null,
    company_managerId: paramOf(url, "company_manager") || null,
    companyId: paramOf(url, "company") || null,
    from: paramOf(url, "from") || null,
    programId: program || null,
    sectionCourseId: paramOf(url, "sectionCourse") || null,
    status: paramOf(url, "status") || null,
    termId: term || null,
    to: paramOf(url, "to") || null,
  };

  const result = await runServerEffect(
    exportReport({ actor, filter, now: new Date(), slug: params.slug })
  );

  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }

  return csvResponse(result.value.csv, result.value.fileName);
};
