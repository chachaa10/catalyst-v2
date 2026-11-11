import type { ServerLoad } from "@sveltejs/kit";

import { placeholderAuditors } from "#lib/admin/people.ts";

export const load: ServerLoad = () => ({
  rows: placeholderAuditors,
});
