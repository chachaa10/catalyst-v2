import {
  certificateReceiptFormSchema,
  recordCertificateReceipt,
  confirmMoaCoverage,
  confirmMoaCoverageFormSchema,
  configureRequirementModeFormSchema,
  createPlacementHold,
  createPlacementHoldFormSchema,
  decideOvertimeAuthorization,
  decideOvertimeFormSchema,
  moaProposalRejectReasonFormSchema,
  overtimeDenyReasonFormSchema,
  recordRequirementReceiptFormSchema,
  releasePlacementHold,
  releasePlacementHoldFormSchema,
  requirementReturnReasonFormSchema,
  reviewMoaProposal,
  reviewMoaProposalFormSchema,
  reviewRequirementFormSchema,
  reviewTimeRecord,
  reviewTimeRecordFormSchema,
  timeRecordReturnReasonFormSchema,
} from "@catalyst-v2/core/ojt-records";
import {
  configureRequirementSubmissionMode,
  recordRequirementPhysicalReceipt,
  reviewRequirementSubmission,
} from "@catalyst-v2/core/requirements";
import { Schema } from "effect";

import {
  formatAdviserDate,
  formatAdviserMinutes,
  holdSourceLabel,
  moaProposalKindLabel,
  moaProposalStatusOf,
  requirementModeLabel,
  requirementStatusLabel,
} from "#lib/features/adviser/work-records.ts";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import {
  coverageLabels,
  failureOf,
  formValuesOf,
  holdLabels,
  moaProposalReviewLabels,
  overtimeLabels,
  releaseHoldLabels,
  requirementModeLabels,
  requirementReceiptLabels,
  requirementReviewLabels,
  targetOf,
  timeRecordReviewLabels,
} from "#lib/server/adviser/forms.server.ts";
import { loadAdviserWorkspace } from "#lib/server/adviser/work-records.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const dateRange = (from: string, until: string | null) =>
  until === null
    ? `from ${formatAdviserDate(from)} with no fixed end date`
    : `from ${formatAdviserDate(from)} to ${formatAdviserDate(until)}`;

export const load = (async ({ locals, params }) => {
  const { account, actor } = await loadRoleHome(locals.session, "adviser");

  const deferred = (async () =>
    await loadAdviserWorkspace({
      actor,
      placementId: params.placement,
    }))();

  return {
    account,
    placementSlug: params.placement,
    deferred,
  };
}) satisfies PageServerLoad;

export const actions = {
  recordCertificate: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(certificateReceiptFormSchema, {
        errors: "all",
      })(formValuesOf(await request.formData()))
    );

    if (!decoded.ok) {
      return failureOf(decoded.error, "recordCertificate", {
        certifiedHours: "Enter the certified hours as a positive whole number.",
        physicalReceipt:
          "Confirm that you received the physical certificate from the student.",
      });
    }

    const result = await runServerEffect(
      recordCertificateReceipt({
        actor,
        placementId: params.placement,
        certifiedHours: decoded.value.certifiedHours,
        physicalReceipt: decoded.value.physicalReceipt === "yes",
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "recordCertificate");
    }

    const { previousHours, certifiedHours, satisfied } = result.value;

    const summary =
      previousHours === null || previousHours === certifiedHours
        ? `Physical certificate received with ${certifiedHours} certified hours.`
        : `Physical certificate received. Certified hours changed from ${previousHours} to ${certifiedHours}.`;

    return {
      action: "recordCertificate",
      message: `${summary} ${satisfied ? "Requirement satisfied." : "A corrected certificate is required."} Official credit is unchanged.`,
    };
  },
  confirmCoverage: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(confirmMoaCoverageFormSchema, {
        errors: "all",
      })(formValuesOf(formData))
    );

    if (!decoded.ok) {
      return failureOf(decoded.error, "confirmCoverage", coverageLabels);
    }

    const result = await runServerEffect(
      confirmMoaCoverage({
        actor,
        agreementReference: decoded.value.agreementReference ?? null,
        coveredFrom: decoded.value.coveredFrom,
        coveredUntil: decoded.value.coveredUntil ?? null,
        documentId: decoded.value.documentId ?? null,
        notes: decoded.value.notes ?? null,
        notarized: true,
        placementId: params.placement,
        ...(decoded.value.proposalId === undefined
          ? undefined
          : { proposalId: decoded.value.proposalId }),
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "confirmCoverage", coverageLabels);
    }

    const coverage = result.value;

    return {
      action: "confirmCoverage",
      message: `Confirmed notarized MOA coverage ${dateRange(coverage.coveredFrom, coverage.coveredUntil)}${coverage.agreementReference === null ? "" : ` under agreement ${coverage.agreementReference}`}.`,
      target: coverage.slug,
    };
  },
  createHold: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(createPlacementHoldFormSchema, {
        errors: "all",
      })(formValuesOf(formData))
    );

    if (!decoded.ok) {
      return failureOf(decoded.error, "createHold", holdLabels);
    }

    const result = await runServerEffect(
      createPlacementHold({
        actor,
        endsOn: decoded.value.endsOn ?? null,
        placementId: params.placement,
        reason: decoded.value.reason,
        source: decoded.value.source,
        startsOn: decoded.value.startsOn,
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "createHold", holdLabels);
    }

    const hold = result.value;

    return {
      action: "createHold",
      message: `${holdSourceLabel(hold.source)} hold recorded from ${formatAdviserDate(hold.startsOn)} ${hold.endsOn === null ? "until released" : `to ${formatAdviserDate(hold.endsOn)}`}. Attendance is blocked on those dates.`,
      target: hold.slug,
    };
  },
  releaseHold: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();
    const target = targetOf(formData, "holdId");

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(releasePlacementHoldFormSchema, {
        errors: "all",
      })(formValuesOf(formData))
    );

    if (!decoded.ok) {
      return failureOf(decoded.error, "releaseHold", releaseHoldLabels, target);
    }

    const result = await runServerEffect(
      releasePlacementHold({
        actor,
        holdId: decoded.value.holdId,
        placementId: params.placement,
        reason: decoded.value.reason,
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "releaseHold", releaseHoldLabels, target);
    }

    const hold = result.value;

    return {
      action: "releaseHold",
      message: `Released the ${holdSourceLabel(hold.source)} hold that started on ${formatAdviserDate(hold.startsOn)}. Attendance is open again on those dates unless another hold applies.`,
      target: hold.slug,
    };
  },
  decideOvertime: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();
    const target = targetOf(formData, "authorizationId");
    const values = formValuesOf(formData);

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(decideOvertimeFormSchema, { errors: "all" })(
        values
      )
    );

    if (!decoded.ok) {
      return failureOf(decoded.error, "decideOvertime", overtimeLabels, target);
    }

    if (decoded.value.decision === "deny") {
      const reasonDecoded = await runServerEffect(
        Schema.decodeEffect(overtimeDenyReasonFormSchema, {
          errors: "all",
        })({ reason: values["reason"] ?? "" })
      );

      if (!reasonDecoded.ok) {
        return failureOf(
          reasonDecoded.error,
          "decideOvertime",
          overtimeLabels,
          target
        );
      }
    }

    const result = await runServerEffect(
      decideOvertimeAuthorization({
        actor,
        authorizationId: decoded.value.authorizationId,
        decision: decoded.value.decision,
        placementId: params.placement,
        reason: decoded.value.reason ?? null,
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "decideOvertime", overtimeLabels, target);
    }

    const authorization = result.value;

    const range = dateRange(
      authorization.coveredFrom,
      authorization.coveredUntil
    );

    return {
      action: "decideOvertime",
      message:
        decoded.value.decision === "approve"
          ? `Approved the overtime letter covering ${range}. Overtime inside those dates${authorization.maxMinutes === null ? "" : ` and within ${authorization.maxMinutes} minutes`} can count after time records are approved.`
          : `Denied the overtime letter covering ${range}. Pending excess for those dates will not be counted as official credit.`,
      target: authorization.slug,
    };
  },
  configureMode: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();
    const target = targetOf(formData, "requirementSlug");

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(configureRequirementModeFormSchema, {
        errors: "all",
      })(formValuesOf(formData))
    );

    if (!decoded.ok) {
      return failureOf(
        decoded.error,
        "configureMode",
        requirementModeLabels,
        target
      );
    }

    const result = await runServerEffect(
      configureRequirementSubmissionMode({
        actor,
        mode: decoded.value.mode,
        requirementSlug: decoded.value.requirementSlug,
      })
    );

    if (!result.ok) {
      return failureOf(
        result.error,
        "configureMode",
        requirementModeLabels,
        target
      );
    }

    return {
      action: "configureMode",
      message: `Submission mode changed to ${requirementModeLabel(result.value.mode)}.`,
      target: result.value.requirementSlug,
    };
  },
  reviewRequirement: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();
    const target = targetOf(formData, "requirementSlug");
    const values = formValuesOf(formData);

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(reviewRequirementFormSchema, {
        errors: "all",
      })(values)
    );

    if (!decoded.ok) {
      return failureOf(
        decoded.error,
        "reviewRequirement",
        requirementReviewLabels,
        target
      );
    }

    if (decoded.value.decision === "return") {
      const reasonDecoded = await runServerEffect(
        Schema.decodeEffect(requirementReturnReasonFormSchema, {
          errors: "all",
        })({ reason: values["reason"] ?? "" })
      );

      if (!reasonDecoded.ok) {
        return failureOf(
          reasonDecoded.error,
          "reviewRequirement",
          requirementReviewLabels,
          target
        );
      }
    }

    const result = await runServerEffect(
      reviewRequirementSubmission({
        actor,
        decision: decoded.value.decision,
        placementSlug: params.placement,
        reason: decoded.value.reason ?? null,
        requirementSlug: decoded.value.requirementSlug,
      })
    );

    if (!result.ok) {
      return failureOf(
        result.error,
        "reviewRequirement",
        requirementReviewLabels,
        target
      );
    }

    return {
      action: "reviewRequirement",
      message: `The requirement is now ${requirementStatusLabel(result.value.status)}.`,
      target: decoded.value.requirementSlug,
    };
  },
  recordReceipt: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();
    const target = targetOf(formData, "requirementSlug");

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(recordRequirementReceiptFormSchema, {
        errors: "all",
      })(formValuesOf(formData))
    );

    if (!decoded.ok) {
      return failureOf(
        decoded.error,
        "recordReceipt",
        requirementReceiptLabels,
        target
      );
    }

    const result = await runServerEffect(
      recordRequirementPhysicalReceipt({
        actor,
        note: decoded.value.note ?? null,
        placementSlug: params.placement,
        requirementSlug: decoded.value.requirementSlug,
      })
    );

    if (!result.ok) {
      return failureOf(
        result.error,
        "recordReceipt",
        requirementReceiptLabels,
        target
      );
    }

    return {
      action: "recordReceipt",
      message: `Physical receipt recorded. The requirement is now ${requirementStatusLabel(result.value.status)}.`,
      target: decoded.value.requirementSlug,
    };
  },
  reviewMoaProposal: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();
    const target = targetOf(formData, "proposalSlug");
    const values = formValuesOf(formData);

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(reviewMoaProposalFormSchema, {
        errors: "all",
      })(values)
    );

    if (!decoded.ok) {
      return failureOf(
        decoded.error,
        "reviewMoaProposal",
        moaProposalReviewLabels,
        target
      );
    }

    if (decoded.value.decision === "reject") {
      const reasonDecoded = await runServerEffect(
        Schema.decodeEffect(moaProposalRejectReasonFormSchema, {
          errors: "all",
        })({ reason: values["reason"] ?? "" })
      );

      if (!reasonDecoded.ok) {
        return failureOf(
          reasonDecoded.error,
          "reviewMoaProposal",
          moaProposalReviewLabels,
          target
        );
      }
    }

    const result = await runServerEffect(
      reviewMoaProposal({
        actor,
        decision: decoded.value.decision,
        placementId: params.placement,
        proposalId: decoded.value.proposalSlug,
        reason: decoded.value.reason ?? null,
      })
    );

    if (!result.ok) {
      return failureOf(
        result.error,
        "reviewMoaProposal",
        moaProposalReviewLabels,
        target
      );
    }

    const status = moaProposalStatusOf(result.value.status);

    return {
      action: "reviewMoaProposal",
      message:
        status.key === "approved"
          ? `Approved the ${moaProposalKindLabel(result.value.kind).toLowerCase()} proposal. Confirm MOA coverage dates to turn the terms into coverage.`
          : `Rejected the ${moaProposalKindLabel(result.value.kind).toLowerCase()} proposal. The student can submit revised terms.`,
      target: result.value.slug,
    };
  },
  reviewTimeRecord: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();
    const target = targetOf(formData, "slug");
    const values = formValuesOf(formData);

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(reviewTimeRecordFormSchema, {
        errors: "all",
      })(values)
    );

    if (!decoded.ok) {
      return failureOf(
        decoded.error,
        "reviewTimeRecord",
        timeRecordReviewLabels,
        target
      );
    }

    const { value } = decoded;

    if (value.decision === "return") {
      const reasonDecoded = await runServerEffect(
        Schema.decodeEffect(timeRecordReturnReasonFormSchema, {
          errors: "all",
        })({ reason: values["reason"] ?? "" })
      );

      if (!reasonDecoded.ok) {
        return failureOf(
          reasonDecoded.error,
          "reviewTimeRecord",
          timeRecordReviewLabels,
          target
        );
      }
    }

    const result = await runServerEffect(
      reviewTimeRecord({
        actor,
        decision: value.decision,
        reason: value.reason ?? null,
        slug: value.slug,
        ...(value.breakMinutes === undefined
          ? undefined
          : { breakMinutes: value.breakMinutes }),
        ...(value.renderedMinutes === undefined
          ? undefined
          : { renderedMinutes: value.renderedMinutes }),
        ...(value.timeIn === undefined ? undefined : { timeIn: value.timeIn }),
        ...(value.timeOut === undefined
          ? undefined
          : { timeOut: value.timeOut }),
        ...(value.workDate === undefined
          ? undefined
          : { workDate: value.workDate }),
      })
    );

    if (!result.ok) {
      return failureOf(
        result.error,
        "reviewTimeRecord",
        timeRecordReviewLabels,
        target
      );
    }

    const { renderedMinutes, slug, workDate } = result.value;

    let message = `Saved the correction for the time record on ${formatAdviserDate(workDate)}. It now records ${formatAdviserMinutes(renderedMinutes)}.`;

    if (value.decision === "approve") {
      message = `Approved the time record for ${formatAdviserDate(workDate)} (${formatAdviserMinutes(renderedMinutes)}). It can count toward official credit when initial requirements are cleared.`;
    } else if (value.decision === "return") {
      message = `Returned the time record for ${formatAdviserDate(workDate)} for correction. The student can edit and resubmit it.`;
    }

    return {
      action: "reviewTimeRecord",
      message,
      target: slug,
    };
  },
} satisfies Actions;
