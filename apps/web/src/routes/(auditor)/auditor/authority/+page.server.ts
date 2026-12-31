import {
  authorityDecisionSchema,
  authorityReview,
  decideAuthority,
} from "@catalyst-v2/core/verification";
import { error, fail } from "@sveltejs/kit";
import { Schema } from "effect";

import { authorityFieldLabel } from "#lib/features/companies/authority-presentation.ts";
import {
  reviewFailure,
  reviewNoteAction,
} from "#lib/features/companies/verification/review-feedback.server.ts";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const authorityLabels = {
  category: "rejection category",
  decision: "decision",
  reason: "decision reason",
  reference: "request reference",
} as const;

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
  decision: async ({ locals, request, url }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();
    const action = textOf(body, "decision");

    if (action !== "approve" && action !== "reject") {
      return fail(400, {
        error: "Select a decision.",
        fieldErrors: { decision: "Select a decision." },
        message: "Select a decision.",
      });
    }

    const reason = textOf(body, "reason");

    if (reason.length === 0) {
      return fail(400, {
        error: "Enter the decision reason.",
        fieldErrors: { reason: "Enter the decision reason." },
        message: "Enter the decision reason.",
      });
    }

    const reference =
      textOf(body, "reference") || (url.searchParams.get("reference") ?? "");

    const decoded = await runServerEffect(
      Schema.decodeEffect(authorityDecisionSchema)({
        category: textOf(body, "category") || undefined,
        decision: action,
        reason,
        reference,
      })
    );

    if (!decoded.ok) {
      return reviewFailure(decoded.error, authorityLabels);
    }

    const review = await runServerEffect(
      authorityReview(actor, decoded.value.reference)
    );

    if (!review.ok) {
      return reviewFailure(review.error, authorityLabels);
    }

    if (!review.value) {
      const message = "Claim this request before reviewing it.";

      return fail(403, {
        error: message,
        fieldErrors: {},
        message,
      });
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
      return reviewFailure(result.error, authorityLabels);
    }

    if (!result.value) {
      const message =
        "Check the evidence, reason and company status. The request was not saved.";

      return fail(409, { error: message, fieldErrors: {}, message });
    }

    const change =
      decoded.value.decision === "approve" && review.value.value.length > 0
        ? ` ${authorityFieldLabel(review.value.field)}: ${
            review.value.from || "Not set"
          } → ${review.value.value}.`
        : "";

    return {
      message: `${review.value.company}: request ${
        decoded.value.decision === "approve" ? "approved" : "rejected"
      }.${change}`,
      ok: true,
    };
  },
  note: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");

    return await reviewNoteAction(actor, await request.formData(), "note");
  },
  clarify: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");

    return await reviewNoteAction(actor, await request.formData(), "clarify");
  },
} satisfies Actions;
