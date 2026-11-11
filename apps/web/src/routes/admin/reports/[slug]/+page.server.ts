import { listSections } from "@catalyst-v2/core/academics";
import { listCompanies, listMoas } from "@catalyst-v2/core/organizations";
import { listPlacements } from "@catalyst-v2/core/placements";
import { listCases } from "@catalyst-v2/core/verification";
import { error } from "@sveltejs/kit";

import { findReport } from "../../../../lib/admin/reports";
import {
  appErrorMessage,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runtime } from "../../../../lib/server/runtime.server";
import type { PageServerLoad } from "./$types";

export const load = (async ({ params, request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);
  const report = findReport(params.slug);
  if (!report) {
    error(404, "Report not found.");
  }
  const search = url.searchParams.get("search") ?? "";
  const rawStatus = url.searchParams.get("status") ?? "all";
  const status = report.statuses.includes(rawStatus) ? rawStatus : "all";
  const statusFilter = (status === "all" ? undefined : status) as never;

  try {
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
    return { actor, report, rows, search, status, user };
  } catch (error_) {
    error(500, appErrorMessage(error_));
  }
}) satisfies PageServerLoad;
