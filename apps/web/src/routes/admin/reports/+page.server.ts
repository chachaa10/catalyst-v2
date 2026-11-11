import { listSections, listTerms } from "@catalyst-v2/core/academics";
import { listCompanies, listMoas } from "@catalyst-v2/core/organizations";
import { listPlacements } from "@catalyst-v2/core/placements";
import { listCases } from "@catalyst-v2/core/verification";
import { error } from "@sveltejs/kit";

import { reports } from "../../../lib/admin/reports";
import {
  appErrorMessage,
  requireAdmin,
} from "../../../lib/server/admin.server";
import { runtime } from "../../../lib/server/runtime.server";
import type { PageServerLoad } from "./$types";

export const load = (async ({ request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  try {
    const [terms, sections, companies, moas, placements, cases] =
      await Promise.all([
        runtime.runPromise(listTerms({ actor, search: "", state: "all" })),
        runtime.runPromise(
          listSections({ actor, programCode: "", search: "", termCode: "" })
        ),
        runtime.runPromise(listCompanies({ actor, search: "" })),
        runtime.runPromise(listMoas({ actor, search: "" })),
        runtime.runPromise(listPlacements({ actor, search: "" })),
        runtime.runPromise(listCases({ actor, search: "" })),
      ]);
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
  } catch (error_) {
    error(500, appErrorMessage(error_));
  }
}) satisfies PageServerLoad;
