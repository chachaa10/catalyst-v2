import type { Actor } from "@catalyst-v2/core/identity";
import {
  listAssignedCorrections,
  reviewAccountCorrection,
} from "@catalyst-v2/core/requests";
import { fail } from "@sveltejs/kit";

import { readOf, failWith, textOf } from "./admin-load.server";
import { runServerEffect } from "./effect-result.server";

export const loadCorrections = async (actor: Actor) => ({
  queue: readOf(await runServerEffect(listAssignedCorrections({ actor }))),
});

export const submitCorrection = async (actor: Actor, request: Request) => {
  const fields = await request.formData();
  const slug = textOf(fields, "slug");
  const reason = textOf(fields, "reason").trim();
  const decision = textOf(fields, "decision");

  if (reason.length < 10 || reason.length > 1000) {
    return fail(400, {
      error: "Enter a review explanation of 10 to 1,000 characters.",
      slug,
    });
  }

  if (
    decision !== "approved" &&
    decision !== "rejected" &&
    decision !== "under_review"
  ) {
    return fail(400, { error: "Choose a review decision.", slug });
  }

  const result = await runServerEffect(
    reviewAccountCorrection({ actor, slug, reason, decision })
  );

  if (!result.ok) {
    return failWith(result.error);
  }

  if (result.value === "verification_required") {
    return fail(409, {
      error:
        "The account holder must verify the new email address before approval.",
      slug,
    });
  }

  const message = {
    approved: "Correction approved. The account now uses the reviewed values.",
    rejected: "Correction rejected. The account details stayed the same.",
    under_review:
      "Clarification requested. The account holder can read your question in their notices.",
  };

  return { error: undefined, message: message[decision], slug };
};
