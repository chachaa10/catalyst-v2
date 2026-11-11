import {
  decideMembership,
  listMemberships,
} from "@catalyst-v2/core/organizations";
import type { RequestEvent } from "@sveltejs/kit";

import { toActionFailure } from "../../../lib/server/action";
import { loadAdminActor } from "../../../lib/server/admin-actor";
import { runtime } from "../../../lib/server/runtime.server";

export const load = async ({ request, url }: RequestEvent) => {
  const { actor } = await loadAdminActor(request.headers);
  const search = url.searchParams.get("search") ?? "";
  const statusParam = url.searchParams.get("status") ?? "";
  const status =
    statusParam === "pending" ||
    statusParam === "active" ||
    statusParam === "revoked"
      ? statusParam
      : undefined;
  const memberships = await runtime.runPromise(
    listMemberships({ actor, search, status })
  );
  return { memberships, search, status: statusParam };
};

export const actions = {
  decide: async ({ request }: RequestEvent) => {
    const { actor } = await loadAdminActor(request.headers);
    const form = await request.formData();
    const membershipId = String(form.get("membershipId") ?? "");
    const decision = String(form.get("decision") ?? "");
    const reason = String(form.get("reason") ?? "");
    if (decision !== "approve" && decision !== "revoke") {
      return toActionFailure(new Error("Bad decision."));
    }
    try {
      await runtime.runPromise(
        decideMembership({ actor, decision, membershipId, reason })
      );
      return { success: true };
    } catch (error) {
      return toActionFailure(error);
    }
  },
};
