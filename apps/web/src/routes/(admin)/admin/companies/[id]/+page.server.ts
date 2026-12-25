import { auditForTarget } from "@catalyst-v2/core/audit";
import { deactivateAccount } from "@catalyst-v2/core/identity";
import { getCompany } from "@catalyst-v2/core/organizations";
import { redirect } from "@sveltejs/kit";

import { failWith, readOf, textOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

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

export const actions = {
  deactivateRepresentative: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const body = await request.formData();
    const userId = textOf(body, "userId");
    const reason = textOf(body, "reason");

    const result = await runServerEffect(
      deactivateAccount({ actor, reason, userId })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(
      cookies,
      "Representative access revoked. Recruitment is paused until a successor is approved.",
      {
        changes: [
          "Representative access: Active → Revoked",
          "Recruitment: Active → Paused",
          "Company verification and placements: Preserved",
        ],
        surface: "toast",
        title: "Representative vacancy",
      }
    );

    return redirect(303, `/admin/companies/${params.id}`);
  },
} satisfies Actions;
