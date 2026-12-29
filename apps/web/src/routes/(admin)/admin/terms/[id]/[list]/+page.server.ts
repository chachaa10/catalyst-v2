import { readOperationalList } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";

import { pageOf, pageSlice } from "#lib/server/admin-load.server.ts";
import { appErrorStatus } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { humanizeError } from "#lib/server/error-message.server.ts";
import { operationalInput } from "#lib/server/operational-list.server.ts";

import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ request, url, params }) => {
  const input = await operationalInput(request, url, params);
  const result = await runServerEffect(readOperationalList(input));

  if (!result.ok) {
    error(appErrorStatus(result.error), humanizeError(result.error));
  }

  return {
    title: input.kind === "enrollments" ? "Enrollments" : "Adviser assignments",
    search: input.search,
    path: url.pathname,
    term: result.value.term,
    columns: result.value.columns,
    ...pageSlice(result.value.rows, pageOf(url.searchParams.get("page")), 10),
  };
};
