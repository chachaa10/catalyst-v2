import { auditForTarget } from "@catalyst-v2/core/audit";
import { getCompany } from "@catalyst-v2/core/organizations";

import { readOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const [companyResult, auditResult] = await Promise.all([
    runServerEffect(getCompany({ actor, companyId: params.id })),
    runServerEffect(
      auditForTarget({ actor, targetId: params.id, targetType: "company" })
    ),
  ]);

  return {
    audit: readOf(auditResult),
    company: readOf(companyResult),
  };
}) satisfies PageServerLoad;
