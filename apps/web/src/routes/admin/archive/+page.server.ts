import { recordSensitiveRead } from "@catalyst-v2/core/audit";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  isArchiveType,
  listArchive,
  readArchiveRecord,
} from "@catalyst-v2/core/reporting";
import type {
  ArchiveFilter,
  ArchiveItem,
  ArchiveRecord,
} from "@catalyst-v2/core/reporting";
import { error } from "@sveltejs/kit";

import { loadAdminActor } from "#lib/server/admin-actor.js";
import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import { requirePermission } from "#lib/server/permission.js";

import type { PageServerLoad } from "./$types";

const pageSizes = new Set([10, 20, 50]);
const defaultPageSize = 20;
const dateRangeMessage =
  "The From date is after the To date. Move From before To.";

const value = (raw: string | null) => (raw ?? "").trim();

const dayOrNull = (raw: string | null) => {
  const text = value(raw);
  return /^\d{4}-\d{2}-\d{2}$/u.test(text) ? text : null;
};

/** A page past the end clamps once the read names the row count. */
const pageOf = (raw: string | null) => {
  const page = Math.trunc(Number(value(raw)));
  return Number.isFinite(page) && page > 0 ? page : 1;
};

const sizeOf = (raw: string | null) => {
  const size = Math.trunc(Number(value(raw)));
  return pageSizes.has(size) ? size : defaultPageSize;
};

/**
 * A failed read shows a named failure instead of an empty list.
 * A denied read and a missing record keep their own status page.
 */
const failureOf = (cause: unknown): { message: string } => {
  const message = appErrorMessage(cause);
  const status = appErrorStatus(cause);
  if (status < 500) {
    error(status, message);
  }
  return { message };
};

interface ArchiveView {
  from: string;
  to: string;
  type: string;
}

/** The page frame for a read that did not answer. The filter stays visible. */
const failedFrame = (input: {
  dateError: string | null;
  filter: ArchiveView;
  message: string;
  pageSize: number;
}) => ({
  dateError: input.dateError,
  filter: input.filter,
  page: 1,
  pageSize: input.pageSize,
  record: null,
  recordFailure: null,
  rowCount: 0,
  rows: { failure: { message: input.message }, ok: false as const },
});

/** Read the open record. A failed open keeps the list and names the failure. */
const openRecord = async (actor: Actor, item: ArchiveItem | undefined) => {
  if (item === undefined) {
    return { record: null, recordFailure: null };
  }
  const opened = await runServerEffect(
    readArchiveRecord({ actor, id: item.id, type: item.type })
  );
  if (!opened.ok) {
    return { record: null, recordFailure: failureOf(opened.error) };
  }
  return { record: opened.value, recordFailure: null };
};

/**
 * An archived placement carries the student record. The read writes a row
 * before the record leaves the server.
 */
const writeSensitiveRead = async (
  actor: Actor,
  record: ArchiveRecord | null
) => {
  if (record?.type !== "placement") {
    return;
  }
  const read = await runServerEffect(
    recordSensitiveRead({
      actor,
      read: "student_record",
      targetId: record.id,
      targetType: "placement",
    })
  );
  if (!read.ok) {
    error(appErrorStatus(read.error), appErrorMessage(read.error));
  }
};

export const load = (async ({ request, url }) => {
  const { actor } = await loadAdminActor(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "archive",
    targetType: "archive",
  });

  const typeParam = value(url.searchParams.get("type"));
  const filter: ArchiveFilter = {
    from: dayOrNull(url.searchParams.get("from")),
    to: dayOrNull(url.searchParams.get("to")),
    type: isArchiveType(typeParam) ? typeParam : "all",
  };
  const view = {
    from: filter.from ?? "",
    to: filter.to ?? "",
    type: filter.type ?? "all",
  };
  const pageSize = sizeOf(url.searchParams.get("size"));
  const requestedPage = pageOf(url.searchParams.get("page"));

  // A reversed range is named next to the dates. It never reads as no rows.
  const dateError =
    view.from && view.to && view.from > view.to ? dateRangeMessage : null;
  if (dateError) {
    return failedFrame({
      dateError,
      filter: view,
      message: dateError,
      pageSize,
    });
  }

  const listed = await runServerEffect(listArchive({ actor, filter }));
  if (!listed.ok) {
    return failedFrame({
      dateError: null,
      filter: view,
      message: failureOf(listed.error).message,
      pageSize,
    });
  }

  const { rowCount, rows } = listed.value;
  const pageCount = Math.max(1, Math.ceil(rowCount / pageSize));
  const page = Math.min(requestedPage, pageCount);

  // The open link keeps the filter, so the record sits in the listed rows.
  const recordId = value(url.searchParams.get("record"));
  const item: ArchiveItem | undefined = recordId
    ? rows.find((row) => row.id === recordId)
    : undefined;
  if (recordId && !item) {
    error(404, "The archived record is not in this view.");
  }

  const opened = await openRecord(actor, item);
  await writeSensitiveRead(actor, opened.record);

  return {
    dateError: null,
    filter: view,
    page,
    pageSize,
    record: opened.record,
    recordFailure: opened.recordFailure,
    rowCount,
    rows: { ok: true as const, value: rows },
  };
}) satisfies PageServerLoad;
