import { normalizeWarWeek } from "@catalyst-v2/core/ojt-records";
import { redirect } from "@sveltejs/kit";

import { readWarIndex } from "#lib/server/student/work/war.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const copyJournal = url.searchParams.get("copyJournal")?.trim() ?? "";

  if (copyJournal.length > 0) {
    const weekParam = url.searchParams.get("week")?.trim() ?? "";

    const normalized =
      weekParam.length > 0 ? normalizeWarWeek(weekParam) : null;

    if (normalized !== null) {
      redirect(
        307,
        `/student/war/${normalized}?copyJournal=${encodeURIComponent(copyJournal)}`
      );
    }
  }

  const resolveDeferred = async () => ({
    war: await readWarIndex({ actor }),
  });

  const deferred = resolveDeferred();

  return { deferred };
}) satisfies PageServerLoad;
