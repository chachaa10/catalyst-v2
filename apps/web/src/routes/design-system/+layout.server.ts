import { dev } from "$app/env";
import { error } from "@sveltejs/kit";

import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = () => {
  if (!dev) {
    error(404, "Not found");
  }
};
