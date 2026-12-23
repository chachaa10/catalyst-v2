import type { Actor } from "@catalyst-v2/core/identity";
import {
  RequestConflictError,
  listAssignedCorrections,
  reviewAccountCorrection,
} from "@catalyst-v2/core/requests";
import { fail } from "@sveltejs/kit";

import { ENV } from "@/env.server";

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
    reviewAccountCorrection({
      actor,
      baseUrl: ENV.BETTER_AUTH_URL,
      slug,
      reason,
      decision,
    })
  );

  if (!result.ok) {
    if (result.error instanceof RequestConflictError) {
      return fail(409, {
        error: "The correction request is not available for review.",
        slug,
      });
    }

    return failWith(result.error);
  }

  if (result.value === "verification_required") {
    return {
      error: undefined,
      message:
        "Approval paused. A one-time link was sent to the proposed email address. The account holder must verify it before the change takes effect.",
      slug,
    };
  }

  const message = {
    approved: "Correction approved. The account now uses the reviewed values.",
    rejected: "Correction rejected. The account details stayed the same.",
    under_review:
      "Clarification requested. The account holder can read your question in their notices.",
  };

  return { error: undefined, message: message[decision], slug };
};
