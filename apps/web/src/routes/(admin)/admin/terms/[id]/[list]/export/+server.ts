import { exportOperationalList } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";

import { appErrorStatus } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { humanizeError } from "#lib/server/error-message.server.ts";
import { operationalInput } from "#lib/server/operational-list.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ request, url, params }) => {
  const input = await operationalInput(request, url, params);
  const format = url.searchParams.get("format");

  if (format !== "csv" && format !== "xlsx") {
    error(400, "Choose CSV or XLSX.");
  }

  const result = await runServerEffect(
    exportOperationalList({ ...input, format })
  );

  if (!result.ok) {
    error(appErrorStatus(result.error), humanizeError(result.error));
  }

  return new Response(new Uint8Array(result.value), {
    headers: {
      "Content-Type":
        format === "csv"
          ? "text/csv; charset=utf-8"
          : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${input.kind}.${format}"`,
      "Cache-Control": "private, no-store",
    },
  });
};
