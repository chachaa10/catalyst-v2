import {
  confirmMoaCoverage,
  createPlacementHold,
  decideOvertimeAuthorization,
  listMoaCoverages,
  listOvertimeAuthorizations,
  listPlacementHolds,
  readPlacementWorkSummary,
  releasePlacementHold,
} from "@catalyst-v2/core/ojt-records";
import {
  configureRequirementSubmissionMode,
  listAdviserRequirements,
  recordRequirementPhysicalReceipt,
  reviewRequirementSubmission,
} from "@catalyst-v2/core/requirements";
import { fail } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const textOf = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value.trim();
};

const optionalTextOf = (formData: FormData, name: string) => {
  const value = textOf(formData, name);

  return value.length === 0 ? null : value;
};

const failureOf = (cause: unknown, action: string) => {
  const failure = diagnose(cause);

  return fail(failure.status ?? 400, {
    action,
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
  });
};

export const load = (async ({ locals, params }) => {
  const { account, actor } = await loadRoleHome(locals.session, "adviser");
  const placementId = params.placement;

  const [
    summaryResult,
    requirementsResult,
    coveragesResult,
    holdsResult,
    overtimeResult,
  ] = await Promise.all([
    runServerEffect(readPlacementWorkSummary({ actor, placementId })),
    runServerEffect(
      listAdviserRequirements({ actor, placementSlug: placementId })
    ),
    runServerEffect(listMoaCoverages({ actor, placementId })),
    runServerEffect(listPlacementHolds({ actor, placementId })),
    runServerEffect(listOvertimeAuthorizations({ actor, placementId })),
  ]);

  const summary = summaryResult.ok ? summaryResult.value : null;

  return {
    account,
    coverages: coveragesResult.ok ? coveragesResult.value : [],
    error: summaryResult.ok ? null : diagnose(summaryResult.error).message,
    holds: holdsResult.ok ? holdsResult.value : [],
    overtime: overtimeResult.ok ? overtimeResult.value : [],
    placementSlug: placementId,
    requirements:
      requirementsResult.ok && requirementsResult.value !== null
        ? requirementsResult.value
        : null,
    summary,
  };
}) satisfies PageServerLoad;

export const actions = {
  confirmCoverage: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();

    const result = await runServerEffect(
      confirmMoaCoverage({
        actor,
        agreementReference: optionalTextOf(formData, "agreementReference"),
        coveredFrom: textOf(formData, "coveredFrom"),
        coveredUntil: optionalTextOf(formData, "coveredUntil"),
        documentId: optionalTextOf(formData, "documentId"),
        notes: optionalTextOf(formData, "notes"),
        notarized: formData.get("notarized") === "on",
        placementId: params.placement,
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "confirmCoverage");
    }

    return {
      action: "confirmCoverage",
      message: `Coverage from ${result.value.coveredFrom} to ${result.value.coveredUntil ?? "no fixed expiry"} was confirmed for ${params.placement}.`,
    };
  },
  createHold: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();

    const source =
      textOf(formData, "source") === "company" ? "company" : "school";

    const result = await runServerEffect(
      createPlacementHold({
        actor,
        endsOn: optionalTextOf(formData, "endsOn"),
        placementId: params.placement,
        reason: textOf(formData, "reason"),
        source,
        startsOn: textOf(formData, "startsOn"),
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "createHold");
    }

    return {
      action: "createHold",
      message: `A ${source} hold was recorded from ${result.value.startsOn} to ${result.value.endsOn ?? "until released"}.`,
    };
  },
  releaseHold: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();

    const result = await runServerEffect(
      releasePlacementHold({
        actor,
        holdId: textOf(formData, "holdId"),
        placementId: params.placement,
        reason: textOf(formData, "reason"),
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "releaseHold");
    }

    return {
      action: "releaseHold",
      message: `The hold that started on ${result.value.startsOn} was released.`,
    };
  },
  decideOvertime: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();

    const decision =
      textOf(formData, "decision") === "deny" ? "deny" : "approve";

    const result = await runServerEffect(
      decideOvertimeAuthorization({
        actor,
        authorizationId: textOf(formData, "authorizationId"),
        decision,
        placementId: params.placement,
        reason: optionalTextOf(formData, "reason"),
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "decideOvertime");
    }

    return {
      action: "decideOvertime",
      message: `The overtime letter covering ${result.value.coveredFrom} to ${result.value.coveredUntil ?? "placement coverage"} was ${decision === "approve" ? "approved" : "denied"}.`,
    };
  },
  configureMode: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();
    const requirementSlug = textOf(formData, "requirementSlug");
    const mode = textOf(formData, "mode");

    const result = await runServerEffect(
      configureRequirementSubmissionMode({
        actor,
        mode,
        requirementSlug,
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "configureMode");
    }

    return {
      action: "configureMode",
      message: `${requirementSlug} now uses ${result.value.mode} submission.`,
    };
  },
  reviewRequirement: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();

    const decision =
      textOf(formData, "decision") === "return" ? "return" : "approve";

    const requirementSlug = textOf(formData, "requirementSlug");

    const result = await runServerEffect(
      reviewRequirementSubmission({
        actor,
        decision,
        placementSlug: params.placement,
        reason: optionalTextOf(formData, "reason"),
        requirementSlug,
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "reviewRequirement");
    }

    return {
      action: "reviewRequirement",
      message: `${requirementSlug} is now ${result.value.status.replaceAll("_", " ")}.`,
    };
  },
  recordReceipt: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();
    const requirementSlug = textOf(formData, "requirementSlug");

    const result = await runServerEffect(
      recordRequirementPhysicalReceipt({
        actor,
        note: optionalTextOf(formData, "note"),
        placementSlug: params.placement,
        requirementSlug,
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "recordReceipt");
    }

    return {
      action: "recordReceipt",
      message: `Physical receipt for ${requirementSlug} was recorded with status ${result.value.status}.`,
    };
  },
} satisfies Actions;
