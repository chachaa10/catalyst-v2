import type { ServerLoad } from "@sveltejs/kit";

import { placeholderStudents } from "#lib/admin/people.ts";

export const load: ServerLoad = () => ({
  rows: placeholderStudents,
});
