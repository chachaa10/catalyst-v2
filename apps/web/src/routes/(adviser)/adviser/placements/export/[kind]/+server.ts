import { exportEvaluationReport } from "@catalyst-v2/core/ojt-records";
import { error } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params, url }) => {
  const { actor } = await loadRoleHome(locals.session, "adviser");

  const report = await runServerEffect(
    exportEvaluationReport({
      actor,
      kind: params.kind,
      format: url.searchParams.get("format") ?? "xlsx",
      search: url.searchParams.get("search") ?? "",
    })
  );

  if (!report.ok) {
    const detail = diagnose(report.error);
    error(detail.status ?? 500, detail.message);
  }

  return new Response(new Uint8Array(report.value.bytes), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": report.value.contentType,
      "Content-Disposition": `attachment; filename="${report.value.filename}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
};
