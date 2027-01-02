import type { ServerLoad } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { readMfaOverview } from "#lib/server/mfa.server.ts";
import { readSecurityPage } from "#lib/server/security/account-security.server.ts";
import { roleSecurityActions } from "#lib/server/security/role-security.server.ts";
import { db } from "@/services";

export const load: ServerLoad = async ({ locals }) => {
  const role = "company_representative" as const;
  const { account, actor } = await loadRoleHome(locals.session, role);
  const currentSessionToken = locals.session?.session.token ?? "";

  const deferred = (async () => {
    const security = await readSecurityPage({ actor, currentSessionToken });

    const mfa = await readMfaOverview({
      database: db,
      role,
      twoFactorEnabled:
        security.kind === "ready" ? security.value.twoFactorEnabled : false,
      userId: actor.userId,
    });

    return { mfa, role, security };
  })();

  return { account, deferred };
};

export const actions = roleSecurityActions("company_representative");
