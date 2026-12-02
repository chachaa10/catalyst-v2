import {
  respondOfferSchema,
  withdrawApplicationSchema,
} from "@catalyst-v2/core/applications/contract";
import { fail } from "@sveltejs/kit";
import { z } from "zod";

import { withoutBracketHint } from "#lib/feedback/action-toast.ts";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnApplication,
  ojtFailureStatus,
  requireOjt,
  respondToOwnOffer,
  withdrawOwnApplication,
} from "#lib/server/ojt/marketplace.server.js";

import { studentFeedback } from "../../feedback.js";
import type { Actions, PageServerLoad } from "./$types";

const respondFormSchema = z.object({
  offerId: z.string().trim().min(1, "This page holds no open offer to answer."),
  response: z.enum(["accept", "decline"]),
});

const withdrawFormSchema = z.object({
  reason: z.string().trim().min(5, "State the reason in 5 characters or more."),
});

const fieldErrors = (error: z.ZodError) => z.flattenError(error).fieldErrors;

export const load = (async ({ parent, params, url }) => {
  const { actor } = await parent();
  const application = requireOjt(
    await getOwnApplication({ actor, applicationId: params.id })
  );

  return {
    application,
    offerId: application.offerId,
    receipt: url.searchParams.get("receipt") === "1",
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
    search: (url.searchParams.get("search") ?? "").trim(),
  };
}) satisfies PageServerLoad;

export const actions = {
  respond: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();
    const parsed = respondFormSchema.safeParse({
      offerId: String(body.get("offerId") ?? ""),
      response: body.get("response") === "decline" ? "decline" : "accept",
    });
    if (!parsed.success) {
      return fail(400, {
        fieldErrors: fieldErrors(parsed.error),
        message: parsed.error.issues[0]?.message ?? "Check the offer answer.",
      });
    }
    // The core contract checks the same shape before the write.
    respondOfferSchema.parse(parsed.data);

    // Recheck the page record before the commit. A stale tab can hold an old
    // offer id after the company withdraws the offer or the student answers.
    const current = await getOwnApplication({
      actor,
      applicationId: params.id,
    });
    if (!current.ok) {
      return fail(ojtFailureStatus(current.failure), {
        message: current.failure.message,
      });
    }
    if (current.value.offerId !== parsed.data.offerId) {
      return fail(409, {
        message:
          "The offer changed since this page opened. Reload the page to read the current state.",
      });
    }

    const entry =
      parsed.data.response === "accept"
        ? studentFeedback.acceptOffer
        : studentFeedback.declineOffer;
    const same =
      (parsed.data.response === "accept" &&
        current.value.offerStatus === "accepted") ||
      (parsed.data.response === "decline" &&
        current.value.offerStatus === "declined");
    if (same) {
      return {
        notice: withoutBracketHint(entry.success),
        unchanged: true,
        response: parsed.data.response,
      };
    }

    const result = await respondToOwnOffer({
      actor,
      offerId: parsed.data.offerId,
      response: parsed.data.response,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: withoutBracketHint(
          entry.failure.replace("<reason>", result.failure.message)
        ),
      });
    }

    return {
      notice: withoutBracketHint(entry.success),
      response: parsed.data.response,
    };
  },
  withdraw: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();
    const parsed = withdrawFormSchema.safeParse({
      reason: String(body.get("reason") ?? ""),
    });
    if (!parsed.success) {
      return fail(400, {
        fieldErrors: fieldErrors(parsed.error),
        message: parsed.error.issues[0]?.message ?? "Check the reason.",
      });
    }
    withdrawApplicationSchema.parse({
      applicationId: params.id,
      reason: parsed.data.reason,
    });

    const result = await withdrawOwnApplication({
      actor,
      applicationId: params.id,
      reason: parsed.data.reason,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: withoutBracketHint(
          studentFeedback.withdrawApplication.failure.replace(
            "<reason>",
            result.failure.message
          )
        ),
      });
    }

    return {
      notice: withoutBracketHint(studentFeedback.withdrawApplication.success),
    };
  },
} satisfies Actions;
