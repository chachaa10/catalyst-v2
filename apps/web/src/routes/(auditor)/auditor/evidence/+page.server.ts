import {
  decideEvidence,
  defineEvidenceRule,
  evidenceComplianceSchema,
  evidenceDecisionSchema,
  evidenceDesk,
  evidenceReview,
  evidenceRuleSchema,
  requestEvidenceCompliance,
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

import type { Actions, PageServerLoad } from "./$types";

const ruleLabels = {
  alternatives: "alternatives",
  applicability: "applicability",
  correctionInstructions: "correction instructions",
  formats: "allowed formats",
  instructions: "submission instructions",
  justification: "justification",
  maxKb: "size limit",
  name: "requirement name",
  organizationTypes: "organization types",
  required: "required",
  trackExpiry: "expiry tracking",
} as const;

const complianceLabels = {
  companyId: "company",
  ruleId: "evidence requirement",
} as const;

const decisionLabels = {
  action: "decision",
  category: "rejection category",
  feedback: "feedback",
  id: "renewal",
  submissionRevision: "submission version",
  version: "checklist version",
} as const;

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

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(evidenceRuleSchema)({
        alternatives: textOf(body, "alternatives"),
        applicability: textOf(body, "applicability"),
        correctionInstructions: textOf(body, "correctionInstructions"),
        formats: textOf(body, "formats"),
        instructions: textOf(body, "instructions"),
        justification: textOf(body, "justification"),
        maxKb: textOf(body, "maxKb"),
        name: textOf(body, "name"),
        organizationTypes: textOf(body, "organizationTypes") || "*",
        required: body.has("required"),
        trackExpiry: body.has("trackExpiry"),
      })
    );

    if (!decoded.ok) {
      return reviewFailure(decoded.error, ruleLabels);
    }

    const result = await runServerEffect(
      defineEvidenceRule(actor, decoded.value)
    );

    if (!result.ok) {
      return reviewFailure(result.error, ruleLabels);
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

    const decoded = await runServerEffect(
      Schema.decodeEffect(evidenceComplianceSchema)({
        companyId: textOf(body, "companyId"),
        ruleId: textOf(body, "ruleId"),
      })
    );

    if (!decoded.ok) {
      return reviewFailure(decoded.error, complianceLabels);
    }

    const result = await runServerEffect(
      requestEvidenceCompliance(actor, decoded.value)
    );

    if (!result.ok) {
      return reviewFailure(result.error, complianceLabels);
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

    const decoded = await runServerEffect(
      Schema.decodeEffect(evidenceDecisionSchema)({
        action: "approve",
        feedback: "",
        id: textOf(body, "id"),
        submissionRevision: textOf(body, "submissionRevision"),
        version: textOf(body, "version"),
      })
    );

    if (!decoded.ok) {
      return reviewFailure(decoded.error, decisionLabels);
    }

    const result = await runServerEffect(decideEvidence(actor, decoded.value));

    if (!result.ok) {
      return reviewFailure(result.error, decisionLabels);
    }

    if (result.value === null) {
      const message =
        "Reload the renewal, claim it in the queue and approve the current submission with a future expiry.";

      return fail(409, { error: message, fieldErrors: {}, message });
    }

    setAuditorFlash(
      cookies,
      `${result.value.reference}: Evidence approved. New expiry ${
        result.value.expiry
      }. Other restrictions still apply.`,
      { title: "Evidence approved" }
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

    const decoded = await runServerEffect(
      Schema.decodeEffect(evidenceDecisionSchema)({
        action: "revision",
        feedback,
        id: textOf(body, "id"),
        submissionRevision: textOf(body, "submissionRevision"),
        version: textOf(body, "version"),
      })
    );

    if (!decoded.ok) {
      return reviewFailure(decoded.error, decisionLabels);
    }

    const result = await runServerEffect(decideEvidence(actor, decoded.value));

    if (!result.ok) {
      return reviewFailure(result.error, decisionLabels);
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

    setAuditorFlash(
      cookies,
      `${result.value.reference}: Evidence returned for correction. ${feedback}${deadline}`,
      { title: "Evidence returned for correction" }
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
