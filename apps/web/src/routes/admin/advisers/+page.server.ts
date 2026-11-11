import type { ServerLoad } from "@sveltejs/kit";

import { placeholderAdvisers } from "#lib/admin/people.ts";

export const load: ServerLoad = () => ({
  rows: placeholderAdvisers,
});
