import { guardRole } from "../../../lib/server/role-guard";
import type { LayoutServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const data = await parent();
  return guardRole(data, "employer");
}) satisfies LayoutServerLoad;
