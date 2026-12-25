import {
  decideEvidence,
  defineEvidenceRule,
  evidenceDesk,
  evidenceReview,
  requestEvidenceCompliance,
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
  const result = await runServerEffect(evidenceDesk(actor));

  if (!result.ok) {
    console.error(result.error);
    error(500, "Could not load evidence renewals.");
  }

  if (!result.value) {
    error(403, "Evidence renewals are unavailable for this account.");
  }

  const reference = url.searchParams.get("reference") ?? "";

  const review =
    reference === ""
      ? null
      : await runServerEffect(evidenceReview(actor, reference));

  if (review !== null && !review.ok) {
    console.error(review.error);
    error(500, "Could not load the renewal review.");
  }

  if (review !== null && review.value === null) {
    error(403, "Claim this renewal in the queue to review it.");
  }

  return {
    account,
    desk: result.value,
    review: review?.value ?? null,
  };
}) satisfies PageServerLoad;

export const actions = {
  define: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();

    const result = await runServerEffect(
      defineEvidenceRule(actor, {
        alternatives: textOf(body, "alternatives"),
        applicability: textOf(body, "applicability"),
        correctionInstructions: textOf(body, "correctionInstructions"),
        formats: textOf(body, "formats"),
        instructions: textOf(body, "instructions"),
        justification: textOf(body, "justification"),
        maxKb: Number(body.get("maxKb")),
        name: textOf(body, "name"),
        organizationTypes: textOf(body, "organizationTypes") || "*",
        required: body.has("required"),
        trackExpiry: body.has("trackExpiry"),
      })
    );

    if (!result.ok) {
      return reviewFailure(result.error);
    }

    if (result.value === null) {
      const message =
        "Check the checklist fields, allowed format, size limit and recorded justification.";

      return fail(400, { error: message, fieldErrors: {}, message });
    }

    return {
      message: `Published ${result.value.name} version ${String(
        result.value.version
      )}. Existing submissions keep the checklist version used for their review.`,
      ok: true,
    };
  },

  request: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();

    const result = await runServerEffect(
      requestEvidenceCompliance(actor, {
        companyId: textOf(body, "companyId"),
        ruleId: textOf(body, "ruleId"),
      })
    );

    if (!result.ok) {
      return reviewFailure(result.error);
    }

    if (result.value === null) {
      const message =
        "Choose a verified company and a checklist version the company does not already hold. A pending renewal or duplicate request blocks this action.";

      return fail(409, { error: message, fieldErrors: {}, message });
    }

    return {
      message: `Sent a separate compliance request to ${
        result.value.companyName
      } for ${result.value.ruleName} version ${String(
        result.value.ruleVersion
      )}.`,
      ok: true,
    };
  },

  approve: async ({ locals, request, cookies }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();

    const result = await runServerEffect(
      decideEvidence(actor, {
        action: "approve",
        feedback: "",
        id: textOf(body, "id"),
        submissionRevision: Number(body.get("submissionRevision")),
        version: textOf(body, "version"),
      })
    );

    if (!result.ok) {
      return reviewFailure(result.error);
    }

    if (result.value === null) {
      const message =
        "Reload the renewal, claim it in the queue and approve the current submission with a future expiry.";

      return fail(409, { error: message, fieldErrors: {}, message });
    }

    cookies.set(
      "registration-result",
      `${result.value.reference}: Evidence approved. New expiry ${
        result.value.expiry
      }. Other restrictions still apply.`,
      { maxAge: 60, path: "/auditor/queue" }
    );

    return redirect(303, "/auditor/queue?view=completed");
  },

  correction: async ({ locals, request, cookies }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();
    const feedback = textOf(body, "feedback");

    if (feedback.length === 0) {
      const message = "Enter feedback for the correction.";

      return fail(400, {
        error: message,
        fieldErrors: { feedback: message },
        message,
      });
    }

    const result = await runServerEffect(
      decideEvidence(actor, {
        action: "revision",
        feedback,
        id: textOf(body, "id"),
        submissionRevision: Number(body.get("submissionRevision")),
        version: textOf(body, "version"),
      })
    );

    if (!result.ok) {
      return reviewFailure(result.error);
    }

    if (result.value === null) {
      const message =
        "Reload the renewal, claim it in the queue and give feedback for the current submission.";

      return fail(409, { error: message, fieldErrors: {}, message });
    }

    const deadline =
      result.value.correctionDeadline === ""
        ? ""
        : ` Submit corrected evidence by ${result.value.correctionDeadline}.`;

    cookies.set(
      "registration-result",
      `${result.value.reference}: Evidence returned for correction. ${feedback}${deadline}`,
      { maxAge: 60, path: "/auditor/queue" }
    );

    return redirect(303, "/auditor/queue?view=revision");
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
