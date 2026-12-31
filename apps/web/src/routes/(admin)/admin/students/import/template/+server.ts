import { studentImportTemplate } from "@catalyst-v2/core/students";
import type { ImportFormat } from "@catalyst-v2/core/students";

import { requireAdmin } from "#lib/server/admin.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ request, url }) => {
  await requireAdmin(request.headers);

  const format: ImportFormat =
    url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";

  const template = studentImportTemplate(format);

  return new Response(template.bytes, {
    headers: {
      "content-disposition": `attachment; filename="${template.filename}"`,
      "content-type": template.contentType,
    },
  });
};
