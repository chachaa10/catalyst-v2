import { listAdviserSectionCourses } from "#lib/server/ojt/gateway.server.js";

import type { PageServerLoad } from "./$types";

export const load = (async ({ depends, parent }) => {
  depends("app:adviser");
  const { actor } = await parent();

  return { sections: await listAdviserSectionCourses({ actor }) };
}) satisfies PageServerLoad;
