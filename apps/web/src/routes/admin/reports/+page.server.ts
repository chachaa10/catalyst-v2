import { listSections, listTerms } from "@catalyst-v2/core/academics";
import { listCompanies, listMoas } from "@catalyst-v2/core/organizations";
import { listPlacements } from "@catalyst-v2/core/placements";
import { listCases } from "@catalyst-v2/core/verification";
import { error } from "@sveltejs/kit";
import { Effect } from "effect";

import { reports } from "../../../lib/admin/reports";
import {
  appErrorMessage,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runServerEffect } from "../../../lib/server/effect-result.server";
import type { PageServerLoad } from "./$types";

export const load = (async ({ request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  const result = await runServerEffect(
    Effect.all(
      {
        cases: listCases({ actor, search: "" }),
        companies: listCompanies({ actor, search: "" }),
        moas: listMoas({ actor, search: "" }),
        placements: listPlacements({ actor, search: "" }),
        sections: listSections({
          actor,
          programCode: "",
          search: "",
          termCode: "",
        }),
        terms: listTerms({ actor, search: "", state: "all" }),
      },
      { concurrency: "unbounded" }
    )
  );
  if (!result.ok) {
    error(500, appErrorMessage(result.error));
  }
  const { cases, companies, moas, placements, sections, terms } = result.value;
  return {
    actor,
    counts: {
      companies: companies.length,
      moas: moas.length,
      placements: placements.length,
      sections: sections.length,
      terms: terms.length,
      verification: cases.length,
    },
    reports,
    user,
  };
}) satisfies PageServerLoad;
