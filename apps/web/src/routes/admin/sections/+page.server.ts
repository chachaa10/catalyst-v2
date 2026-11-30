import { listSections, listTerms } from "@catalyst-v2/core/academics";
import type { SectionRow, TermRow } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";
import { Effect } from "effect";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runServerEffect } from "../../../lib/server/effect-result.server";
import type { PageServerLoad } from "./$types";

const archives = new Set(["active", "archived", "all"]);
const pageSizes = new Set([10, 20, 50]);
const defaultPageSize = 20;

/** One read: a value, or the message that stands in place of the value. */
type ReadResult<T> =
  | { ok: true; value: T }
  | { failure: { message: string }; ok: false };

const pageOf = (raw: string | null) => {
  const page = Math.trunc(Number((raw ?? "").trim()));
  return Number.isFinite(page) && page > 0 ? page : 1;
};

const sizeOf = (raw: string | null) => {
  const size = Math.trunc(Number((raw ?? "").trim()));
  return pageSizes.has(size) ? size : defaultPageSize;
};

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
  const { actor, user } = await requireAdmin(request.headers);
  const search = url.searchParams.get("search") ?? "";
  const programCode = url.searchParams.get("program") ?? "";
  const termCode = url.searchParams.get("term") ?? "";
  const rawArchive = url.searchParams.get("archive") ?? "active";
  const archive = archives.has(rawArchive) ? rawArchive : "active";
  const pageSize = sizeOf(url.searchParams.get("size"));
  const requestedPage = pageOf(url.searchParams.get("page"));

  const result = await runServerEffect(
    Effect.all(
      {
        sections: listSections({
          actor,
          archive,
          programCode,
          search,
          termCode,
        }),
        terms: listTerms({ actor, search: "", state: "all" }),
      },
      { concurrency: "unbounded" }
    )
  );

  const sections: ReadResult<SectionRow[]> = result.ok
    ? { ok: true, value: result.value.sections }
    : { failure: failureOf(result.error), ok: false };
  const terms: TermRow[] = result.ok ? result.value.terms : [];
  const total = sections.ok ? sections.value.length : 0;

  // A page past the end reads the last page, so the count and the rows agree.
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, pageCount);

  return {
    actor,
    archive,
    page,
    pageSize,
    programCode,
    search,
    sections,
    termCode,
    terms,
    total,
    user,
  };
}) satisfies PageServerLoad;
