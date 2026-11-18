import {
  decideMembership,
  listMemberships,
} from "@catalyst-v2/core/organizations";
import type { MembershipStatus } from "@catalyst-v2/core/organizations";
import { fail, message, superValidate } from "sveltekit-superforms";
import type { ErrorStatus } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { feedback, fill } from "#lib/feedback/register.ts";
import { toActionFailure } from "#lib/server/action.js";
import { loadAdminActor } from "#lib/server/admin-actor.js";
import { appErrorMessage } from "#lib/server/admin.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import { loadCan } from "#lib/server/permission.js";
import { runtime } from "#lib/server/runtime.server.js";

import type { Actions, PageServerLoad } from "./$types";
import { decideMembershipSchema } from "./schema.js";

const statuses = ["pending", "active", "revoked"] as const;

const toStatus = (value: string): MembershipStatus | undefined =>
  statuses.find((status) => status === value);

const entries = {
  approve: feedback.approveMembership,
  reject: feedback.rejectMembership,
  revoke: feedback.revokeMembership,
} as const;

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const can = await loadCan(actor);
  const search = (url.searchParams.get("search") ?? "").trim();
  const status = toStatus(url.searchParams.get("status") ?? "");
  const memberships = await runtime.runPromise(
    listMemberships({ actor, search, status })
  );
  return {
    canDecide: can("membership", "decide"),
    decideForm: await superValidate(
      {
        decision: memberships[0]?.status === "pending" ? "approve" : "revoke",
        membershipId: memberships[0]?.id ?? "",
        reason: "",
      },
      zod4(decideMembershipSchema),
      { errors: false }
    ),
    memberships,
    search,
    status: status ?? "",
  };
}) satisfies PageServerLoad;

export const actions = {
  decide: async ({ request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const decideForm = await superValidate(
      request,
      zod4(decideMembershipSchema)
    );
    if (!decideForm.valid) {
      return fail(400, { announce: undefined, decideForm, notice: undefined });
    }
    const result = await runServerEffect(
      decideMembership({
        actor,
        decision: decideForm.data.decision,
        membershipId: decideForm.data.membershipId,
        reason: decideForm.data.reason,
      })
    );
    const entry = entries[decideForm.data.decision];
    if (!result.ok) {
      const failure = toActionFailure(result.error);
      return message(
        decideForm,
        fill(entry.failure, { reason: appErrorMessage(result.error) }),
        { status: failure.status as ErrorStatus }
      );
    }
    return { announce: entry.announce, decideForm, notice: entry.success };
  },
} satisfies Actions;
