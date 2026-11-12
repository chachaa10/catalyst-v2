import type { ServerLoad } from "@sveltejs/kit";

import { listAdvisers } from "#lib/server/people.server.ts";

export const load: ServerLoad = async () => ({
  rows: await listAdvisers(),
});
