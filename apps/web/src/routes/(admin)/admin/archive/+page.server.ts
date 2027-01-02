import {
  archiveTypes,
  restoreArchive,
  listArchive,
  readArchiveRecord,
} from "@catalyst-v2/core/reporting";
import type { ArchiveFilter, ArchiveRecord } from "@catalyst-v2/core/reporting";
import { fail } from "@sveltejs/kit";
import { Schema, Result } from "effect";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import {
  pageOf,
  pageWindow,
  paramOf,
  readOf,
  sizeOf,
} from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const typeParameter = paramOf(url, "type");

  const matched = archiveTypes.find((value) => value === typeParameter);

  const type = matched ?? "all";

  const from = paramOf(url, "from");

  const to = paramOf(url, "to");

  const search = paramOf(url, "search");

  const filter: ArchiveFilter = {
    search,
    from: from || null,
    to: to || null,
    type,
  };

  const recordId = paramOf(url, "id");

  const recordType = paramOf(url, "recordType");

  const pageNumber = pageOf(url.searchParams.get("page"));
  const pageSize = sizeOf(url.searchParams.get("size"));

  const deferred = (async () => {
    const result = await runServerEffect(
      listArchive({
        actor,
        filter,
        pagination: { page: pageNumber, size: pageSize },
      })
    );

    const read: ReadResult<typeof result.value> = result.ok
      ? { ok: true, value: result.value }
      : readOf(result);

    const sliced = result.ok
      ? {
          ...pageWindow(result.value.rowCount, pageNumber, pageSize),
          rows: result.value.rows,
        }
      : { ...pageWindow(0, pageNumber, pageSize), rows: [] };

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

    return { page: sliced, record, records: read };
  })();

  return {
    search,
    from,
    recordId,
    to,
    type,
    deferred,
  };
}) satisfies PageServerLoad;

const decode = Schema.decodeUnknownResult(
  Schema.Struct({
    type: Schema.Literals(archiveTypes),
    id: Schema.NonEmptyString,
    archivedAt: Schema.NonEmptyString,
  })
);

export const actions = {
  restore: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const fields = await request.formData();
    const parsed = decode(Object.fromEntries(fields));

    if (Result.isFailure(parsed)) {
      return fail(400, { problem: "Select an archived record." });
    }

    const result = await runServerEffect(
      restoreArchive({ actor, ...parsed.success })
    );

    if (!result.ok) {
      console.error(result.error);

      return fail(409, {
        problem:
          "This record could not be restored. Refresh the Archive and check current assignments.",
      });
    }

    return { restored: parsed.success.id };
  },
} satisfies Actions;
