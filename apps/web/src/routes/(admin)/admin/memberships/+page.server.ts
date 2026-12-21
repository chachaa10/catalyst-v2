import { listMemberships } from "@catalyst-v2/core/organizations";

import { runtime } from "#lib/server/runtime.server.js";

import type { PageServerLoad } from "./$types";

const statuses = ["pending", "active", "revoked"] as const;

const toStatus = (value: string) => statuses.find((status) => status === value);

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();
  const status = toStatus(url.searchParams.get("status") ?? "");

  const memberships = await runtime.runPromise(
    status === undefined
      ? listMemberships({ actor, search })
      : listMemberships({ actor, search, status })
  );

  return { memberships, search, status: status ?? "" };
}) satisfies PageServerLoad;
