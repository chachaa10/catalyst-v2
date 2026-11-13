import { listSections } from "@catalyst-v2/core/academics";
import type { AppServices } from "@catalyst-v2/core/layers";
import { listCompanies, listMoas } from "@catalyst-v2/core/organizations";
import { listPlacements } from "@catalyst-v2/core/placements";
import { listCases } from "@catalyst-v2/core/verification";
import { error } from "@sveltejs/kit";
import type { Effect } from "effect";

import { findReport } from "../../../../lib/admin/reports";
import {
  appErrorMessage,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runServerEffect } from "../../../../lib/server/effect-result.server";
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

  let rowsEffect: Effect.Effect<object[], unknown, AppServices>;
  if (params.slug === "placements") {
    rowsEffect = listPlacements({ actor, search, status: statusFilter });
  } else if (params.slug === "companies") {
    rowsEffect = listCompanies({ actor, search, status: statusFilter });
  } else if (params.slug === "moas") {
    rowsEffect = listMoas({ actor, search, status: statusFilter });
  } else if (params.slug === "verification") {
    rowsEffect = listCases({ actor, search, status: statusFilter });
  } else {
    rowsEffect = listSections({ actor, programCode: "", search, termCode: "" });
  }
  const result = await runServerEffect(rowsEffect);
  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }
  const rows: object[] = result.value;
  return { actor, report, rows, search, status, user };
}) satisfies PageServerLoad;
