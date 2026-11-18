import { recordSensitiveRead } from "@catalyst-v2/core/audit";
import {
  isArchiveType,
  listArchive,
  readArchiveRecord,
} from "@catalyst-v2/core/reporting";
import type { ArchiveFilter, ArchiveItem } from "@catalyst-v2/core/reporting";
import { error } from "@sveltejs/kit";

import { loadAdminActor } from "#lib/server/admin-actor.js";
import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import { requirePermission } from "#lib/server/permission.js";

import type { PageServerLoad } from "./$types";

const value = (raw: string | null) => (raw ?? "").trim();

const dayOrNull = (raw: string | null) => {
  const text = value(raw);
  return /^\d{4}-\d{2}-\d{2}$/u.test(text) ? text : null;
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

  const listed = await runServerEffect(listArchive({ actor, filter }));
  if (!listed.ok) {
    error(appErrorStatus(listed.error), appErrorMessage(listed.error));
  }
  const { rowCount, rows } = listed.value;

  // The open link keeps the filter, so the record sits in the listed rows.
  const recordId = value(url.searchParams.get("record"));
  const item: ArchiveItem | undefined = recordId
    ? rows.find((row) => row.id === recordId)
    : undefined;
  if (recordId && !item) {
    error(404, "The archived record is not in this view.");
  }

  const opened =
    item === undefined
      ? null
      : await runServerEffect(
          readArchiveRecord({ actor, id: item.id, type: item.type })
        );
  if (opened && !opened.ok) {
    error(appErrorStatus(opened.error), appErrorMessage(opened.error));
  }
  const record = opened?.ok ? opened.value : null;

  // An archived placement carries the student record. The read writes a row
  // before the record leaves the server.
  if (record && record.type === "placement") {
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
  }

  return {
    filter: {
      from: filter.from ?? "",
      to: filter.to ?? "",
      type: filter.type ?? "all",
    },
    record,
    rowCount,
    rows,
  };
}) satisfies PageServerLoad;
