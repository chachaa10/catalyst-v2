import {
  registrationDecisionSchema,
  registrationReview,
  registrationLabels,
  proposalLabels,
  decideRegistration,
  rejectionCategories,
  resolveDuplicate,
  resolveDuplicateSchema,
} from "@catalyst-v2/core/verification";
import { error, fail, redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import {
  reviewFailure,
  reviewNoteAction,
} from "#lib/features/companies/verification/review-feedback.server.ts";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setAuditorFlash } from "#lib/server/flash.server.ts";
import { readFileUpload } from "#lib/server/upload.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const decisionLabels = {
  ...registrationLabels,
  action: "decision",
  category: "rejection category",
  confirmed: "confirmation",
  evidence: "supporting evidence",
  feedback: "feedback",
  notes: "internal notes",
  reference: "registration request",
  revision: "registration version",
  source: "official source",
  summary: "decision summary",
} as const;

const duplicateLabels = {
  candidateCompanyId: "company match",
  reason: "resolution note",
  reference: "registration request",
  status: "resolution",
} as const;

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
  const decoded = await runServerEffect(
    Schema.decodeUnknownEffect(resolveDuplicateSchema)({
      candidateCompanyId: textOf(body, "candidateCompanyId"),
      reason: textOf(body, "reason"),
      reference: textOf(body, "reference"),
      status: textOf(body, "status"),
    })
  );

  if (!decoded.ok) {
    return reviewFailure(decoded.error, duplicateLabels);
  }

  const result = await runServerEffect(resolveDuplicate(actor, decoded.value));

  if (!result.ok) {
    return reviewFailure(result.error, duplicateLabels);
  }

  if (!result.value) {
    const message = "Check your assignment and the duplicate candidate.";

    return fail(409, { error: message, fieldErrors: {}, message });
  }

  return {
    duplicateMessage:
      decoded.value.status === "confirmed"
        ? `Duplicate confirmed for ${decoded.value.reference}. Both company records remain separate.`
        : `Marked as separate from ${decoded.value.reference}.`,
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

    const upload = await readFileUpload(body.get("evidence"), {
      allowedTypes: null,
      maxBytes: 1_200_000,
      messages: { tooLarge: "Choose a JPEG up to 1.2 MB." },
    });

    if (upload.problem !== undefined) {
      const message = upload.problem;

      return fail(400, {
        error: message,
        fieldErrors: { evidence: message },
        message,
      });
    }

    const evidence = upload.file?.base64 ?? "";

    const decoded = await runServerEffect(
      Schema.decodeEffect(registrationDecisionSchema)({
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

    if (!decoded.ok) {
      return reviewFailure(decoded.error, decisionLabels);
    }

    const result = await runServerEffect(
      decideRegistration(actor, decoded.value)
    );

    if (!result.ok) {
      return reviewFailure(result.error, decisionLabels);
    }

    if (!result.value) {
      const message =
        "Check your assignment, confirmation and feedback. Return at least one item or give a rejection category and explanation.";

      return fail(409, { error: message, fieldErrors: {}, message });
    }

    const proposal = textOf(body, "proposal") === "true";

    setAuditorFlash(
      cookies,
      proposal
        ? `${decoded.value.reference}: ${
            {
              approve: "Host verified",
              revision: "Host returned for correction",
              reject: "Host rejected",
            }[decoded.value.action]
          }. Student notified.`
        : `${decoded.value.reference}: ${
            {
              approve: "Company and representative approved",
              revision: "Whole registration returned",
              reject: "Registration rejected",
            }[decoded.value.action]
          }. Representative notified.`,
      { title: "Registration decision recorded" }
    );

    return redirect(
      303,
      `/auditor/queue?view=${decoded.value.action === "revision" ? "revision" : "completed"}`
    );
  },
} satisfies Actions;
