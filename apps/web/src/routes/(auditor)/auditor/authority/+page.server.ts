import {
  authorityDecisionSchema,
  authorityReview,
  decideAuthority,
} from "@catalyst-v2/core/verification";
import { error, fail } from "@sveltejs/kit";
import { Option, Schema } from "effect";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) => {
  const { actor, account } = await loadRoleHome(locals.session, "auditor");

  const query = url.searchParams.get("reference") ?? "";
  const result = await runServerEffect(authorityReview(actor, query));

  if (!result.ok) {
    console.error(result.error);
    error(500, "Could not load company requests.");
  }

  return { account, query, review: result.value };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ locals, request, url }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();

    const reference =
      textOf(body, "reference") || (url.searchParams.get("reference") ?? "");

    const decoded = Schema.decodeUnknownOption(authorityDecisionSchema)({
      category: textOf(body, "category") || undefined,
      decision: textOf(body, "decision"),
      reason: textOf(body, "reason"),
      reference,
    });

    if (Option.isNone(decoded)) {
      return fail(400, { message: "Select a decision and write the reason." });
    }

    const review = await runServerEffect(
      authorityReview(actor, decoded.value.reference)
    );

    if (!review.ok || !review.value) {
      return fail(403, { message: "Claim this request before reviewing it." });
    }

    const result = await runServerEffect(
      decideAuthority(
        actor,
        decoded.value.reference,
        decoded.value.decision,
        decoded.value.reason,
        decoded.value.category
      )
    );

    if (!result.ok) {
      console.error(result.error);

      return fail(500, { message: "Could not save the request. Try again." });
    }

    if (!result.value) {
      return fail(409, {
        message:
          "Check the evidence, reason and company status. The request was not saved.",
      });
    }

    return {
      message: `${review.value.company}: request ${decoded.value.decision === "approve" ? "approved" : "rejected"}.`,
    };
  },
} satisfies Actions;
