import type { Actor } from "@catalyst-v2/core/identity";
import { readStudentOjtRecordDetail } from "@catalyst-v2/core/ojt-records";
import { Option, Schema } from "effect";

import {
  renderOjtRecordsCsv,
  renderOjtRecordsHtml,
} from "#lib/features/student/records/export.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

export type OjtRecordsExportFormat = "csv" | "html";

const exportFormatSchema = Schema.Literals(["csv", "html"]);

export const parseOjtRecordsExportFormat = (value: string | null) => {
  const parsed = Schema.decodeUnknownOption(exportFormatSchema)(value ?? "csv");

  return Option.isNone(parsed) ? null : parsed.value;
};

export type OjtRecordsExportResult =
  | {
      ok: true;
      value: {
        body: string;
        contentType: string;
        disposition: "attachment" | "inline";
        fileName: string;
      };
    }
  | {
      message: string;
      ok: false;
      status: 400 | 403 | 404 | 503;
    };

const safeFileNamePart = (value: string) => {
  const cleaned = value.replaceAll(/[^a-zA-Z0-9._-]/gu, "-").slice(0, 100);

  return cleaned.length > 0 ? cleaned : "placement";
};

export const exportStudentOjtRecords = async (
  actor: Actor,
  input: { format: OjtRecordsExportFormat; placementSlug: string }
) => {
  const result = await runServerEffect(
    readStudentOjtRecordDetail({
      actor,
      placementSlug: input.placementSlug,
    })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if (failure.code === "NOT_FOUND") {
      return {
        message: "Placement record not found.",
        ok: false,
        status: 404,
      } satisfies OjtRecordsExportResult;
    }

    if (failure.code === "FORBIDDEN") {
      return {
        message: failure.message,
        ok: false,
        status: 403,
      } satisfies OjtRecordsExportResult;
    }

    if (failure.code === "VALIDATION") {
      return {
        message: failure.message,
        ok: false,
        status: 400,
      } satisfies OjtRecordsExportResult;
    }

    return {
      message: "Could not prepare the OJT records export. Try again.",
      ok: false,
      status: 503,
    } satisfies OjtRecordsExportResult;
  }

  const view = result.value;
  const fileNamePart = safeFileNamePart(view.placement.slug);

  if (input.format === "html") {
    return {
      ok: true,
      value: {
        body: renderOjtRecordsHtml(view),
        contentType: "text/html; charset=utf-8",
        disposition: "inline",
        fileName: `ojt-summary-${fileNamePart}.html`,
      },
    } satisfies OjtRecordsExportResult;
  }

  return {
    ok: true,
    value: {
      body: renderOjtRecordsCsv(view),
      contentType: "text/csv; charset=utf-8",
      disposition: "attachment",
      fileName: `ojt-summary-${fileNamePart}.csv`,
    },
  } satisfies OjtRecordsExportResult;
};
