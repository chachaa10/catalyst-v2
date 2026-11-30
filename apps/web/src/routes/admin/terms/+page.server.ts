import { listTerms } from "@catalyst-v2/core/academics";
import type { TermRow } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runServerEffect } from "../../../lib/server/effect-result.server";
import { loadCan, requirePermission } from "../../../lib/server/permission.js";
import type { PageServerLoad } from "./$types";

const states = new Set(["all", "planned", "active", "closed"]);
const archives = new Set(["active", "archived", "all"]);

/** One read: a value, or the message that stands in place of the value. */
type ReadResult<T> =
  | { ok: true; value: T }
  | { failure: { message: string }; ok: false };

/**
 * A failed read shows a named failure instead of an empty list.
 * A denied read keeps its own status page.
 */
const failureOf = (cause: unknown): { message: string } => {
  const message = appErrorMessage(cause);
  const status = appErrorStatus(cause);
  if (status < 500) {
    error(status, message);
  }
  return { message };
};

export const load = (async ({ request, url }) => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "term",
    targetType: "term",
  });

  const search = url.searchParams.get("search") ?? "";
  const rawState = url.searchParams.get("state") ?? "all";
  const state = states.has(rawState) ? rawState : "all";
  const rawArchive = url.searchParams.get("archive") ?? "active";
  const archive = archives.has(rawArchive) ? rawArchive : "active";

  const result = await runServerEffect(
    listTerms({ actor, archive, search, state })
  );

  const can = await loadCan(actor);

  const terms: ReadResult<TermRow[]> = result.ok
    ? { ok: true, value: result.value }
    : { failure: failureOf(result.error), ok: false };

  return {
    canCreate: can("term", "create"),
    filter: { archive, search, state },
    terms,
  };
}) satisfies PageServerLoad;
