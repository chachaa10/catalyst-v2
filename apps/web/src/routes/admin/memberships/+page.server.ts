import {
  decideMembership,
  listMemberships,
} from "@catalyst-v2/core/organizations";
import type { RequestEvent } from "@sveltejs/kit";
import { fail, message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { toActionFailure } from "../../../lib/server/action";
import { loadAdminActor } from "../../../lib/server/admin-actor";
import { runServerEffect } from "../../../lib/server/effect-result.server";
import { runtime } from "../../../lib/server/runtime.server";
import { decideMembershipSchema } from "./schema.js";

export const load = async ({ request, url }: RequestEvent) => {
  const { actor } = await loadAdminActor(request.headers);
  const search = (url.searchParams.get("search") ?? "").trim();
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
  const decideEntries = await Promise.all(
    memberships.map(async (membership: { id: string; status: string }) => [
      membership.id,
      await superValidate(
        {
          decision: membership.status === "pending" ? "approve" : "revoke",
          membershipId: membership.id,
          reason: "",
        },
        zod4(decideMembershipSchema)
      ),
    ])
  );
  return {
    decideForms: Object.fromEntries(decideEntries),
    memberships,
    search,
    status: status ?? "",
  };
};

export const actions = {
  decide: async ({ request }: RequestEvent) => {
    const { actor } = await loadAdminActor(request.headers);
    const decideForm = await superValidate(
      request,
      zod4(decideMembershipSchema)
    );
    if (!decideForm.valid) {
      return fail(400, { decideForm });
    }
    const result = await runServerEffect(
      decideMembership({
        actor,
        decision: decideForm.data.decision,
        membershipId: decideForm.data.membershipId,
        reason: decideForm.data.reason,
      })
    );
    if (!result.ok) {
      const failure = toActionFailure(result.error);
      return message(decideForm, String(failure.data.message), {
        status: failure.status as ErrorStatus,
      });
    }
    return { decideForm, success: true };
  },
};
