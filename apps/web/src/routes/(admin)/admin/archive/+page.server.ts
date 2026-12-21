import { listArchive, readArchiveRecord } from "@catalyst-v2/core/reporting";
import type { ArchiveFilter, ArchiveRecord } from "@catalyst-v2/core/reporting";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import {
  pageOf,
  pageSlice,
  paramOf,
  readOf,
  sizeOf,
} from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

const archiveTypes = [
  "term",
  "section",
  "section_course",
  "placement",
  "audit",
] as const;

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const typeParameter = paramOf(url, "type");

  const matched = archiveTypes.find((value) => value === typeParameter);

  const type = matched ?? "all";

  const from = paramOf(url, "from");

  const to = paramOf(url, "to");

  const filter: ArchiveFilter = {
    from: from || null,
    to: to || null,
    type,
  };

  const result = await runServerEffect(listArchive({ actor, filter }));

  const read: ReadResult<typeof result.value> = result.ok
    ? { ok: true, value: result.value }
    : readOf(result);

  const rows = result.ok ? result.value.rows : [];

  const sliced = pageSlice(
    rows,
    pageOf(url.searchParams.get("page")),
    sizeOf(url.searchParams.get("size"))
  );

  const recordId = paramOf(url, "id");

  const recordType = paramOf(url, "recordType");

  const recordResult =
    recordId && archiveTypes.some((value) => value === recordType)
      ? await runServerEffect(
          readArchiveRecord({ actor, id: recordId, type: recordType })
        )
      : null;

  let record: ReadResult<ArchiveRecord> = { message: "", ok: false };

  if (recordResult?.ok === true) {
    record = { ok: true, value: recordResult.value };
  } else if (recordResult !== null) {
    record = readOf(recordResult);
  }

  return {
    from,
    page: sliced,
    record,
    recordId,
    records: read,
    to,
    type,
  };
}) satisfies PageServerLoad;
