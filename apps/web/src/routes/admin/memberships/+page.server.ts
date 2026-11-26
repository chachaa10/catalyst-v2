import { listMemberships } from "@catalyst-v2/core/organizations";
import type { MembershipStatus } from "@catalyst-v2/core/organizations";

import { runtime } from "#lib/server/runtime.server.js";

import type { PageServerLoad } from "./$types";

const statuses = ["pending", "active", "revoked"] as const;

const toStatus = (value: string): MembershipStatus | undefined =>
  statuses.find((status) => status === value);

/**
 * The Admin reads the membership rows for school operations.
 *
 * The Company Auditor owns the decision on a person's access to a company.
 * The Admin does not repeat that decision, so this screen holds no decision
 * control. See AUD-WF-001 in docs/05-auditor/03-workflows-and-status-flows.md.
 */
export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();
  const status = toStatus(url.searchParams.get("status") ?? "");
  const memberships = await runtime.runPromise(
    listMemberships({ actor, search, status })
  );

  return { memberships, search, status: status ?? "" };
}) satisfies PageServerLoad;
