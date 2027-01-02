import { auditForTarget } from "@catalyst-v2/core/audit";
import { getCompany } from "@catalyst-v2/core/organizations";
import { fail } from "@sveltejs/kit";

import { readOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const companyId = params.id;

  const deferred = (async () => {
    const [companyResult, auditResult] = await Promise.all([
      runServerEffect(getCompany({ actor, companyId })),
      runServerEffect(
        auditForTarget({ actor, targetId: companyId, targetType: "company" })
      ),
    ]);

    return {
      audit: readOf(auditResult),
      company: readOf(companyResult),
    };
  })();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  deactivateRepresentative: async ({ request }) => {
    await requireAdmin(request.headers);

    return fail(403, {
      error:
        "Only a Company Auditor handles representative replacement or vacancy. Admin assistance is limited to account recovery.",
    });
  },
} satisfies Actions;
