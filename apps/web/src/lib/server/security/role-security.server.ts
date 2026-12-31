import type { Actor } from "@catalyst-v2/core/identity";
import { fail } from "@sveltejs/kit";
import type { RequestEvent } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { readMfaOverview } from "#lib/server/mfa.server.ts";
import {
  changePasswordFromForm,
  readSecurityPage,
  revokeOtherSessionsFromForm,
  revokeSessionFromForm,
} from "#lib/server/security/account-security.server.ts";
import { db } from "@/services";

export type RoleSecurityRole = "adviser" | "auditor" | "company_representative";

export const loadRoleSecurity = async (
  locals: App.Locals,
  role: RoleSecurityRole
) => {
  const { account, actor } = await loadRoleHome(locals.session, role);

  const security = await readSecurityPage({
    actor,
    currentSessionToken: locals.session?.session.token ?? "",
  });

  const mfa = await readMfaOverview({
    database: db,
    role,
    twoFactorEnabled:
      security.kind === "ready" ? security.value.twoFactorEnabled : false,
    userId: actor.userId,
  });

  return { account, mfa, role, security };
};

const actorFor: (
  locals: App.Locals,
  role: RoleSecurityRole
) => Promise<Actor> = async (locals, role) => {
  const { actor } = await loadRoleHome(locals.session, role);

  return actor;
};

export const roleSecurityActions = (role: RoleSecurityRole) => ({
  changePassword: async ({ locals, request }: RequestEvent) => {
    const actor = await actorFor(locals, role);

    const outcome = await changePasswordFromForm({
      actor,
      formData: await request.formData(),
      headers: request.headers,
      intent: "changePassword",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return outcome.value;
  },
  revokeOtherSessions: async ({ locals }: RequestEvent) => {
    const actor = await actorFor(locals, role);

    const outcome = await revokeOtherSessionsFromForm({
      actor,
      currentSessionToken: locals.session?.session.token ?? "",
      intent: "revokeOthers",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return outcome.value;
  },
  revokeSession: async ({ locals, request }: RequestEvent) => {
    const actor = await actorFor(locals, role);

    const outcome = await revokeSessionFromForm({
      actor,
      currentSessionToken: locals.session?.session.token ?? "",
      formData: await request.formData(),
      intent: "revokeSession",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return outcome.value;
  },
});
