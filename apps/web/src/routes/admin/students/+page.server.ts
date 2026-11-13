import type { ServerLoad } from "@sveltejs/kit";

import { takeFlash } from "#lib/server/flash.server.ts";
import { listStudents } from "#lib/server/people.server.ts";

export const load: ServerLoad = async (event) => ({
  flash: takeFlash(event.cookies),
  rows: await listStudents(),
});
