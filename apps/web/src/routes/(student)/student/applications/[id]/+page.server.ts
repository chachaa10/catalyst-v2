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
import type { OjtFailure } from "#lib/server/ojt/result.server.js";
import { studentFeedback } from "@/routes/(student)/student/feedback.js";

import type { Actions, PageServerLoad } from "./$types";

const respondFormSchema = z.object({
  offerId: z.string().trim().min(1, "This page holds no open offer to answer."),
  response: z.enum(["accept", "decline"]),
});

const withdrawFormSchema = z.object({
  reason: z.string().trim().min(5, "State the reason in 5 characters or more."),
});

const fieldErrors = (error: z.ZodError) => z.flattenError(error).fieldErrors;

const stringField = (form: FormData, name: string) => {
  const value = z.string().safeParse(form.get(name));

  return value.success ? value.data : "";
};

const ojtFailureSchema = z.object({
  code: z.enum([
    "UNAVAILABLE",
    "VALIDATION",
    "UNAUTHORIZED",
    "FORBIDDEN",
    "NOT_FOUND",
    "CONFLICT",
    "DATABASE",
    "INTERNAL",
  ]),
  message: z.string(),
});

const fallbackFailure = {
  code: "INTERNAL",
  message: "The request failed. Try again.",
} satisfies OjtFailure;

const failureOf: (result: { ok: boolean; failure?: unknown }) => OjtFailure = (
  result
) => {
  const parsed = ojtFailureSchema.safeParse(result.failure);

  return parsed.success ? parsed.data : fallbackFailure;
};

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
      offerId: stringField(body, "offerId"),
      response: body.get("response") === "decline" ? "decline" : "accept",
    });

    if (!parsed.success) {
      return fail(400, {
        fieldErrors: fieldErrors(parsed.error),
        message: parsed.error.issues[0]?.message ?? "Check the offer answer.",
      });
    }

    respondOfferSchema.parse(parsed.data);

    const current = await getOwnApplication({
      actor,
      applicationId: params.id,
    });

    if (!current.ok) {
      const failure = failureOf(current);

      return fail(ojtFailureStatus(failure), {
        message: failure.message,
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
      const failure = failureOf(result);

      return fail(ojtFailureStatus(failure), {
        message: withoutBracketHint(
          entry.failure.replace("<reason>", failure.message)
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
      reason: stringField(body, "reason"),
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
      const failure = failureOf(result);

      return fail(ojtFailureStatus(failure), {
        message: withoutBracketHint(
          studentFeedback.withdrawApplication.failure.replace(
            "<reason>",
            failure.message
          )
        ),
      });
    }

    return {
      notice: withoutBracketHint(studentFeedback.withdrawApplication.success),
    };
  },
} satisfies Actions;
