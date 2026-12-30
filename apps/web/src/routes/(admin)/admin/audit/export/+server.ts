import { exportAudit, AuditForbiddenError } from "@catalyst-v2/core/audit";
import { Schema } from "effect";

import { requireAdmin } from "#lib/server/admin.server.ts";
import { auditFilters } from "#lib/server/audit-filters.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ request, url }) => {
  const { actor } = await requireAdmin(request.headers);
  const fields = await request.formData();
  const reason = fields.get("reason");
  const { filter } = auditFilters(url);

  const result = await runServerEffect(
    exportAudit({
      actor,
      filter,
      reason: Schema.is(Schema.String)(reason) ? reason : "",
    })
  );

  if (!result.ok) {
    if (result.error instanceof AuditForbiddenError) {
      return new Response(null, {
        status: result.error.reason === "export_reason_required" ? 400 : 403,
      });
    }

    console.error(result.error);

    return new Response(null, { status: 500 });
  }

  return new Response(result.value, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="audit.csv"',
      "Cache-Control": "private, no-store",
    },
  });
};
