import { exportCompanyReport } from "@catalyst-v2/core/organizations";
import { error } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { companyFilters } from "#lib/server/company-report.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, url }) => {
  const { actor } = await loadRoleHome(locals.session, "auditor");

  const result = await runServerEffect(
    exportCompanyReport({ actor, ...companyFilters(url) })
  );

  if (!result.ok) {
    const detail = diagnose(result.error);
    error(detail.status ?? 500, detail.message);
  }

  return new Response(new Uint8Array(result.value.bytes), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${result.value.filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
};
