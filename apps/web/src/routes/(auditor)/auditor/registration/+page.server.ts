import { Buffer } from "node:buffer";

import {
  registrationReview,
  registrationLabels,
  proposalLabels,
  decideRegistration,
  rejectionCategories,
  resolveDuplicate,
} from "@catalyst-v2/core/verification";
import { error, fail, redirect } from "@sveltejs/kit";

import {
  reviewFailure,
  reviewNoteAction,
} from "#lib/features/company/verification/review-feedback.server.ts";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) => {
  const { actor, account } = await loadRoleHome(locals.session, "auditor");

  const result = await runServerEffect(
    registrationReview(actor, url.searchParams.get("reference") ?? "")
  );

  if (!result.ok) {
    console.error(result.error);
    error(500, "Could not load the review.");
  }

  if (!result.value) {
    error(403, "Claim an available registration to review it.");
  }

  return {
    account,
    review: result.value,
    labels: result.value.proposal ? proposalLabels : registrationLabels,
    categories: rejectionCategories,
  };
}) satisfies PageServerLoad;

const resolveDuplicateForm = async (
  actor: Parameters<typeof resolveDuplicate>[0],
  body: FormData
) => {
  const reference = textOf(body, "reference");
  const status = body.get("status");

  if (status !== "confirmed" && status !== "dismissed") {
    return fail(400, {
      error: "Choose one duplicate resolution.",
      fieldErrors: { status: "Choose one duplicate resolution." },
      message: "Choose one duplicate resolution.",
    });
  }

  const result = await runServerEffect(
    resolveDuplicate(actor, {
      candidateCompanyId: textOf(body, "candidateCompanyId"),
      reason: textOf(body, "reason"),
      reference,
      status,
    })
  );

  if (!result.ok) {
    return reviewFailure(result.error);
  }

  if (!result.value) {
    const message = "Check your assignment and the duplicate candidate.";

    return fail(409, { error: message, fieldErrors: {}, message });
  }

  return {
    duplicateMessage:
      status === "confirmed"
        ? `Duplicate confirmed for ${reference}. Both company records remain separate.`
        : `Marked as separate from ${reference}.`,
    ok: true,
  };
};

export const actions = {
  default: async ({ locals, request, cookies }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();
    const intent = body.get("intent");

    if (intent === "note" || intent === "clarify") {
      return await reviewNoteAction(actor, body, intent);
    }

    if (intent === "resolveDuplicate") {
      return await resolveDuplicateForm(actor, body);
    }

    const action = body.get("decision");

    if (
      body.getAll("reference").length !== 1 ||
      body.getAll("decision").length !== 1 ||
      !(action === "approve" || action === "revision" || action === "reject")
    ) {
      const message = "Choose one request and one decision.";

      return fail(400, {
        error: message,
        fieldErrors: { decision: message },
        message,
      });
    }

    const reference = textOf(body, "reference");
    const upload = body.get("evidence");

    if (upload instanceof File && upload.size > 1_200_000) {
      const message = "Choose a JPEG up to 1.2 MB.";

      return fail(400, {
        error: message,
        fieldErrors: { evidence: message },
        message,
      });
    }

    const evidence =
      upload instanceof File
        ? Buffer.from(await upload.arrayBuffer()).toString("base64")
        : "";

    const result = await runServerEffect(
      decideRegistration(actor, {
        reference,
        revision: Number(body.get("revision")),
        action,
        evidence,
        notes: textOf(body, "notes"),
        source: textOf(body, "source"),
        confirmed: body.has("confirm"),
        feedback: Object.fromEntries(
          Object.keys(registrationLabels).map((key) => [key, textOf(body, key)])
        ),
        summary: textOf(body, "summary"),
        category: textOf(body, "category"),
      })
    );

    if (!result.ok) {
      return reviewFailure(result.error);
    }

    if (!result.value) {
      const message =
        "Check your assignment, confirmation and feedback. Return at least one item or give a rejection category and explanation.";

      return fail(409, { error: message, fieldErrors: {}, message });
    }

    const proposal = textOf(body, "proposal") === "true";

    cookies.set(
      "registration-result",
      proposal
        ? `${reference}: ${
            {
              approve: "Host verified",
              revision: "Host returned for correction",
              reject: "Host rejected",
            }[action]
          }. Student notified.`
        : `${reference}: ${
            {
              approve: "Company and representative approved",
              revision: "Whole registration returned",
              reject: "Registration rejected",
            }[action]
          }. Representative notified.`,
      { path: "/auditor/queue", maxAge: 60 }
    );

    return redirect(
      303,
      `/auditor/queue?view=${action === "revision" ? "revision" : "completed"}`
    );
  },
} satisfies Actions;
