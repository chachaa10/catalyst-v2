import { error } from "@sveltejs/kit";
import type { ServerLoad } from "@sveltejs/kit";

import { findAuditor } from "#lib/admin/people.ts";

export const load: ServerLoad = (event) => {
  const id = (event.params as { id?: string }).id ?? "";
  const auditor = findAuditor(id);
  if (auditor === undefined) {
    throw error(404, "Auditor not found");
  }
  return { auditor };
};
