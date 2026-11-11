import { error } from "@sveltejs/kit";
import type { ServerLoad } from "@sveltejs/kit";

import { findAdviser } from "#lib/admin/people.ts";

export const load: ServerLoad = (event) => {
  const id = (event.params as { id?: string }).id ?? "";
  const adviser = findAdviser(id);
  if (adviser === undefined) {
    throw error(404, "Adviser not found");
  }
  return { adviser };
};
