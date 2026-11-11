import { error } from "@sveltejs/kit";
import type { ServerLoad } from "@sveltejs/kit";

import { findStudent } from "#lib/admin/people.ts";

export const load: ServerLoad = (event) => {
  const id = (event.params as { id?: string }).id ?? "";
  const student = findStudent(id);
  if (student === undefined) {
    throw error(404, "Student not found");
  }
  return { student };
};
