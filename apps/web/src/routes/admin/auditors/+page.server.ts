import type { ServerLoad } from "@sveltejs/kit";

import { listAuditors } from "#lib/server/people.server.ts";

export const load: ServerLoad = async () => ({
  rows: await listAuditors(),
});
