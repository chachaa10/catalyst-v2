import {
  decideMembership,
  decideMembershipSchema,
  listMemberships,
} from "@catalyst-v2/core/organizations";
import type { MembershipRow } from "@catalyst-v2/core/organizations";
import { redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import { failWith, formRecord, readOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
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
      return failWith(decoded.error);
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

    setFlash(cookies, "Membership decision saved.");

    return redirect(307, `/admin/memberships/${decoded.value.membershipId}`);
  },
} satisfies Actions;
