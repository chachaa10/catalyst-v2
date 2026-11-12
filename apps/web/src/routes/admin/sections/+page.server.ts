import { listSections, listTerms } from "@catalyst-v2/core/academics";
import type { SectionRow, TermRow } from "@catalyst-v2/core/academics";
import { error } from "@sveltejs/kit";

import {
  appErrorMessage,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runtime } from "../../../lib/server/runtime.server";
import type { PageServerLoad } from "./$types";

const archives = new Set(["active", "archived", "all"]);

export const load = (async ({ request, url }) => {
  const { actor, user } = await requireAdmin(request.headers);
  const search = url.searchParams.get("search") ?? "";
  const programCode = url.searchParams.get("program") ?? "";
  const termCode = url.searchParams.get("term") ?? "";
  const rawArchive = url.searchParams.get("archive") ?? "active";
  const archive = archives.has(rawArchive) ? rawArchive : "active";

  try {
    const sections: SectionRow[] = await runtime.runPromise(
      listSections({ actor, archive, programCode, search, termCode })
    );
    const terms: TermRow[] = await runtime.runPromise(
      listTerms({ actor, search: "", state: "all" })
    );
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
  } catch (error_) {
    error(500, appErrorMessage(error_));
  }
}) satisfies PageServerLoad;
