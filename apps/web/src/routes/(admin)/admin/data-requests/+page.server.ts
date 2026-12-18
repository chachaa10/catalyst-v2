import {
  dataRequestStatuses,
  decideDataRequest,
  listDataRequests,
} from "@catalyst-v2/core/reporting";
import { fail, redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import {
  failWith,
  formRecord,
  pageOf,
  pageSlice,
  paramOf,
  readOf,
  sizeOf,
} from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const decideDataRequestSchema = Schema.Struct({
  actionTaken: Schema.String.pipe(
    Schema.check(Schema.isMinLength(1), Schema.isMaxLength(200))
  ),
  decision: Schema.Literals(["approved", "rejected"]),
  id: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  reason: Schema.String.pipe(
    Schema.check(Schema.isMinLength(1), Schema.isMaxLength(500))
  ),
});

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const statusParameter = paramOf(url, "status");

  const statusValue = dataRequestStatuses.find(
    (value) => value === statusParameter
  );

  const status = statusValue ?? "";

  const input: Parameters<typeof listDataRequests>[0] = {
    actor,
    now: new Date(),
    status: statusValue ?? null,
  };

  const result = await runServerEffect(listDataRequests(input));

  const read: ReadResult<typeof result.value> = result.ok
    ? { ok: true, value: result.value }
    : readOf(result);

  const rows = result.ok ? result.value : [];

  const sliced = pageSlice(
    rows,
    pageOf(url.searchParams.get("page")),
    sizeOf(url.searchParams.get("size"))
  );

  return {
    page: sliced,
    requests: read,
    status,
  };
}) satisfies PageServerLoad;

export const actions = {
  decide: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(decideDataRequestSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return fail(400, { error: appErrorMessage(decoded.error) });
    }

    const result = await runServerEffect(
      decideDataRequest({
        actionTaken: decoded.value.actionTaken,
        actor,
        decision: decoded.value.decision,
        id: decoded.value.id,
        now: new Date(),
        reason: decoded.value.reason,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(
      cookies,
      decoded.value.decision === "approved"
        ? "Data request approved. The requested data can now be released."
        : "Data request rejected. The request is closed with no release.",
      {
        changes: [`Decision: ${decoded.value.decision}`],
        title: "Data request updated",
      }
    );

    return redirect(307, "/admin/data-requests");
  },
} satisfies Actions;
