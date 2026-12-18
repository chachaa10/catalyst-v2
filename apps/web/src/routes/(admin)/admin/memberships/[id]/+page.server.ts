import {
  decideMembership,
  decideMembershipSchema,
  listMemberships,
} from "@catalyst-v2/core/organizations";
import type { MembershipRow } from "@catalyst-v2/core/organizations";
import { fail, redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import { failWith, formRecord, readOf } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const result = await runServerEffect(listMemberships({ actor, search: "" }));

  const membership = result.ok
    ? (result.value.find((row) => row.id === params.id) ?? null)
    : null;

  let detail: ReadResult<MembershipRow>;

  if (!result.ok) {
    detail = readOf(result);
  } else if (membership === null) {
    detail = { message: "Membership not found.", ok: false };
  } else {
    detail = { ok: true, value: membership };
  }

  return { membership: detail };
}) satisfies PageServerLoad;

export const actions = {
  decide: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(decideMembershipSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return fail(400, { error: appErrorMessage(decoded.error) });
    }

    const result = await runServerEffect(
      decideMembership({
        actor,
        decision: decoded.value.decision,
        membershipId: decoded.value.membershipId,
        reason: decoded.value.reason ?? "",
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    const decisionText =
      decoded.value.decision === "approve"
        ? "Membership approved. The member now has access."
        : "Membership rejected. The requester has no access from this request.";

    const membershipText =
      decoded.value.decision === "revoke"
        ? "Membership revoked. Access from this membership has ended."
        : decisionText;

    let decisionLabel = "Rejected";

    if (decoded.value.decision === "approve") {
      decisionLabel = "Approved";
    }

    if (decoded.value.decision === "revoke") {
      decisionLabel = "Revoked";
    }

    setFlash(cookies, membershipText, {
      changes: [`Decision: ${decisionLabel}`],
      title: "Membership updated",
    });

    return redirect(307, `/admin/memberships/${decoded.value.membershipId}`);
  },
} satisfies Actions;
