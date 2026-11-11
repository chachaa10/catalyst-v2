import { listSections } from "@catalyst-v2/core/academics";
import { listCompanies, listMoas } from "@catalyst-v2/core/organizations";
import { listPlacements } from "@catalyst-v2/core/placements";
import { listCases } from "@catalyst-v2/core/verification";
import { error } from "@sveltejs/kit";

import { findReport, toCsv } from "../../../../../lib/admin/reports";
import { requireAdmin } from "../../../../../lib/server/admin.server";
import { runtime } from "../../../../../lib/server/runtime.server";
import type { RequestHandler } from "./$types";

export const GET = (async ({ params, request, url }) => {
  const { actor } = await requireAdmin(request.headers);
  const report = findReport(params.slug);
  if (!report) {
    error(404, "Report not found.");
  }
  const search = url.searchParams.get("search") ?? "";
  const rawStatus = url.searchParams.get("status") ?? "all";
  const status = report.statuses.includes(rawStatus) ? rawStatus : "all";
  const statusFilter = (status === "all" ? undefined : status) as never;

  let rows: object[] = [];
  if (params.slug === "placements") {
    rows = await runtime.runPromise(
      listPlacements({ actor, search, status: statusFilter })
    );
  } else if (params.slug === "companies") {
    rows = await runtime.runPromise(
      listCompanies({ actor, search, status: statusFilter })
    );
  } else if (params.slug === "moas") {
    rows = await runtime.runPromise(
      listMoas({ actor, search, status: statusFilter })
    );
  } else if (params.slug === "verification") {
    rows = await runtime.runPromise(
      listCases({ actor, search, status: statusFilter })
    );
  } else {
    rows = await runtime.runPromise(
      listSections({ actor, programCode: "", search, termCode: "" })
    );
  }

  const body = toCsv(report.columns, rows as Record<string, unknown>[]);
  return new Response(body, {
    headers: {
      "content-disposition": `attachment; filename="${report.slug}.csv"`,
      "content-type": "text/csv; charset=utf-8",
    },
  });
}) satisfies RequestHandler;
