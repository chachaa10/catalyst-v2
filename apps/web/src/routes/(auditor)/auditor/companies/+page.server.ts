import {
  companyLifecycleStateLabels,
  companyLifecycleStates,
  listCompanyDirectory,
} from "@catalyst-v2/core/organizations";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { paramOf, readOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) => {
  const { account, actor } = await loadRoleHome(locals.session, "auditor");
  const search = paramOf(url, "search");
  const statusParameter = paramOf(url, "status");

  const status = companyLifecycleStates.find(
    (value) => value === statusParameter
  );

  const input: Parameters<typeof listCompanyDirectory>[0] = { actor, search };

  if (status !== undefined) {
    input.status = status;
  }

  const deferred = (async () => {
    const result = await runServerEffect(listCompanyDirectory(input));

    return { companies: readOf(result) };
  })();

  return {
    account,
    deferred,
    search,
    status: status ?? "all",
    statusLabels: companyLifecycleStateLabels,
    statusOptions: companyLifecycleStates.map((value) => ({
      label: companyLifecycleStateLabels[value],
      value,
    })),
  };
}) satisfies PageServerLoad;
