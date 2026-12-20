import { error } from "@sveltejs/kit";

import {
  exportStudentOjtRecords,
  parseOjtRecordsExportFormat,
} from "#lib/server/student/records/export.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { RequestHandler } from "./$types";

const contentDisposition = (
  disposition: "attachment" | "inline",
  fileName: string
) => {
  const encoded = encodeURIComponent(fileName).replaceAll(
    /[!'()*]/gu,
    (char) => `%${(char.codePointAt(0) ?? 0).toString(16).toUpperCase()}`
  );

  const fallback = fileName.replaceAll(/["\\]/gu, "");

  return `${disposition}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
};

export const GET: RequestHandler = async ({ locals, params, url }) => {
  const actor = await requireStudent(locals);
  const format = parseOjtRecordsExportFormat(url.searchParams.get("format"));

  if (format === null) {
    error(400, "Choose a CSV or HTML summary export.");
  }

  const outcome = await exportStudentOjtRecords(actor, {
    format,
    placementSlug: params.placement,
  });

  if (!outcome.ok) {
    error(outcome.status, outcome.message);
  }

  const headers = {
    "Cache-Control": "private, no-store",
    "Content-Disposition": contentDisposition(
      outcome.value.disposition,
      outcome.value.fileName
    ),
    "Content-Type": outcome.value.contentType,
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  };

  const responseHeaders =
    format === "html"
      ? {
          ...headers,
          "Content-Security-Policy":
            "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'",
        }
      : headers;

  return new Response(outcome.value.body, {
    headers: responseHeaders,
    status: 200,
  });
};
