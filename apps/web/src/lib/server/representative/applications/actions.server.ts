import {
  applicationOutcomeSchema,
  bulkReviewApplications,
  bulkReviewApplicationsSchema,
  reviewApplication,
  reviewApplicationSchema,
} from "@catalyst-v2/core/applications";
import type {
  ApplicationOutcome,
  BulkReviewResultItem,
  EmployerBulkReviewStatus,
} from "@catalyst-v2/core/applications";
import { fail } from "@sveltejs/kit";
import type { RequestEvent } from "@sveltejs/kit";
import { Option, Schema } from "effect";

import type { ApplicationsBulkResultView } from "#lib/features/company/applications/types.ts";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

type ActionInput = Pick<RequestEvent, "locals" | "params" | "request">;

const labels = {
  applicationId: "application",
  note: "reason",
  postingId: "posting",
  reason: "reason",
  status: "decision",
} as const;

const failureResponse = (cause: unknown, fieldLabels = labels) => {
  const failure = diagnose(cause, fieldLabels);

  if (failure.status === undefined || failure.status >= 500) {
    console.error(cause);
  }

  return fail(failure.status ?? 500, {
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
    ok: false,
  });
};

const actionMessage = (
  status: "rejected" | "shortlisted" | "under_review",
  input: { companyName: string; studentName: string }
) => {
  if (status === "rejected") {
    return `Rejected ${input.studentName}. The reason is visible to the student. Contact details and files are no longer available.`;
  }

  if (status === "shortlisted") {
    return `${input.studentName} is shortlisted. The student sees this explicit decision.`;
  }

  return `${input.studentName} is now under review. Opening the application did not change its stage.`;
};

export const reviewDecisionAction = async (
  event: ActionInput,
  status: "rejected" | "shortlisted" | "under_review"
) => {
  const { actor } = await loadRoleHome(
    event.locals.session,
    "company_representative"
  );

  const formData = await event.request.formData();

  const applicationId =
    event.params.application !== undefined &&
    event.params.application.length > 0
      ? event.params.application
      : textOf(formData, "applicationId");

  const reason = textOf(formData, "reason");

  const decoded = await runServerEffect(
    Schema.decodeEffect(reviewApplicationSchema)(
      {
        applicationId,
        note: reason.length === 0 ? undefined : reason,
        status,
      },
      { errors: "all" }
    )
  );

  if (!decoded.ok) {
    return failureResponse(decoded.error);
  }

  const result = await runServerEffect(
    reviewApplication({
      actor,
      applicationId: decoded.value.applicationId,
      note: decoded.value.note ?? null,
      status: decoded.value.status,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  return {
    message: actionMessage(status, {
      companyName: result.value.companyName,
      studentName: result.value.studentName,
    }),
    ok: true,
    outcome: result.value.outcome,
  };
};

const parseSelected = (values: readonly FormDataEntryValue[]) =>
  values.flatMap((value) => {
    if (value instanceof File) {
      return [];
    }

    if (value.length === 0) {
      return [];
    }

    const [applicationId, expectedOutcome, expectedRecordVersion] =
      value.split("|");

    if (applicationId === undefined || applicationId.length === 0) {
      return [];
    }

    const decodedOutcome =
      expectedOutcome === undefined || expectedOutcome.length === 0
        ? Option.none<ApplicationOutcome>()
        : Schema.decodeUnknownOption(applicationOutcomeSchema)(expectedOutcome);

    return [
      {
        applicationId,
        expectedOutcome: Option.getOrUndefined(decodedOutcome),
        expectedRecordVersion:
          expectedRecordVersion !== undefined &&
          expectedRecordVersion.length > 0 &&
          Number.isInteger(Number(expectedRecordVersion))
            ? Number(expectedRecordVersion)
            : undefined,
      },
    ];
  });

const skipReasonLabel = (reason: string | null) => {
  if (reason === "changed") {
    return "changed after the preview";
  }

  if (reason === "review_transition_invalid") {
    return "cannot move to that stage";
  }

  if (reason === "status_unchanged") {
    return "already at that stage";
  }

  if (reason === "withdrawn_application") {
    return "withdrawn by the student";
  }

  return "not eligible";
};

const bulkResultView = (result: BulkReviewResultItem) =>
  ({
    applicationId: result.applicationId,
    currentOutcome: result.currentOutcome,
    currentRecordVersion: result.currentRecordVersion,
    outcome: result.outcome,
    reason: result.reason === null ? null : skipReasonLabel(result.reason),
    result: result.result,
    studentName: result.studentName,
  }) satisfies ApplicationsBulkResultView;

const bulkReviewStatusLabel = (status: EmployerBulkReviewStatus) => {
  if (status === "rejected") {
    return "Bulk rejection";
  }

  if (status === "shortlisted") {
    return "Bulk shortlist";
  }

  return "Bulk start review";
};

export const bulkReviewAction = async (event: ActionInput) => {
  const { actor } = await loadRoleHome(
    event.locals.session,
    "company_representative"
  );

  const formData = await event.request.formData();
  const selected = formData.getAll("selected");
  const statusValue = textOf(formData, "status");
  const reason = textOf(formData, "reason");

  const decoded = await runServerEffect(
    Schema.decodeUnknownEffect(bulkReviewApplicationsSchema)(
      {
        applications: parseSelected(selected),
        postingId: textOf(formData, "postingId"),
        reason: reason.length === 0 ? undefined : reason,
        status: statusValue,
      },
      { errors: "all" }
    )
  );

  if (!decoded.ok) {
    return failureResponse(decoded.error);
  }

  const result = await runServerEffect(
    bulkReviewApplications({
      actor,
      applications: decoded.value.applications,
      postingId: decoded.value.postingId,
      reason: decoded.value.reason ?? null,
      status: decoded.value.status,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  const updated = result.value.results.filter(
    (item) => item.result === "updated"
  ).length;

  const skipped = result.value.results.length - updated;
  const action = bulkReviewStatusLabel(result.value.status);

  return {
    bulk: {
      batchId: result.value.batchId,
      results: result.value.results.map(bulkResultView),
      status: result.value.status,
    },
    message: `${action}: ${updated} updated, ${skipped} skipped. Skipped records stay unchanged.`,
    ok: true,
  };
};
