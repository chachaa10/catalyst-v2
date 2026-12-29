import {
  companyReportViews,
  previewCompanyReport,
} from "@catalyst-v2/core/organizations";
import { error } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { pageOf } from "#lib/server/admin-load.server.ts";
import { companyFilters } from "#lib/server/company-report.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, url }) => {
  const { actor, account } = await loadRoleHome(locals.session, "auditor");
  const filters = companyFilters(url);

  const result = await runServerEffect(
    previewCompanyReport({
      actor,
      ...filters,
      page: pageOf(url.searchParams.get("page")),
    })
  );

  if (!result.ok) {
    const detail = diagnose(result.error);
    error(detail.status ?? 500, detail.message);
  }

  return {
    account,
    filters,
    views: Object.entries(companyReportViews),
    query: new URLSearchParams(filters).toString(),
    ...result.value,
  };
};
