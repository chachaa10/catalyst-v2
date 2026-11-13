import { listSections, listTerms } from "@catalyst-v2/core/academics";
import type { SectionRow, TermRow } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";
import { Effect } from "effect";

import {
  appErrorMessage,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runServerEffect } from "../../../lib/server/effect-result.server";
import type { PageServerLoad } from "./$types";

const archives = new Set(["active", "archived", "all"]);

export const load = (async ({ request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);
  const search = url.searchParams.get("search") ?? "";
  const programCode = url.searchParams.get("program") ?? "";
  const termCode = url.searchParams.get("term") ?? "";
  const rawArchive = url.searchParams.get("archive") ?? "active";
  const archive = archives.has(rawArchive) ? rawArchive : "active";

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

  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }

  const sections: SectionRow[] = result.value.sections;
  const terms: TermRow[] = result.value.terms;

  return {
    actor,
    archive,
    programCode,
    search,
    sections,
    termCode,
    terms,
    user,
  };
}) satisfies PageServerLoad;
