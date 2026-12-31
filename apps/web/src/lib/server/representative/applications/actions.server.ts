import {
  applicationOutcomeSchema,
  approveInterviewReschedule,
  approveInterviewRescheduleSchema,
  bulkReviewApplications,
  bulkReviewApplicationsSchema,
  cancelInterview,
  cancelInterviewSchema,
  changeInterview,
  changeInterviewSchema,
  declineInterviewReschedule,
  declineInterviewRescheduleSchema,
  proposeInterviewAlternative,
  proposeInterviewAlternativeSchema,
  recordInterviewAttendance,
  recordInterviewAttendanceSchema,
  reviewApplication,
  reviewApplicationSchema,
  scheduleInterview,
  scheduleInterviewSchema,
} from "@catalyst-v2/core/applications";
import type {
  ApplicationOutcome,
  BulkReviewResultItem,
  EmployerBulkReviewStatus,
} from "@catalyst-v2/core/applications";
import { fail } from "@sveltejs/kit";
import type { RequestEvent } from "@sveltejs/kit";
import { Option, Schema } from "effect";

import type { ApplicationsBulkResultView } from "#lib/features/applications/company/types.ts";
import {
  formatManilaDateTime,
  manilaDateTimeToIso,
} from "#lib/features/ojt/manila.ts";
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

const optionalNumber = (value: string) => {
  const trimmed = value.trim();
  const parsed = Number(trimmed);

  return trimmed.length > 0 && Number.isFinite(parsed) ? parsed : undefined;
};

const timeValue = (value: string) => {
  const trimmed = value.trim();

  return trimmed.length === 0 ? "" : (manilaDateTimeToIso(trimmed) ?? trimmed);
};

const interviewLabels = {
  ...labels,
  durationMinutes: "duration",
  instructions: "instructions",
  interviewId: "interview",
  location: "location",
  mode: "mode",
  phoneContact: "phone",
  requestId: "reschedule request",
  scheduledAt: "interview time",
  videoLink: "video link",
} as const;

export const scheduleInterviewAction = async (event: ActionInput) => {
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

  const mode = textOf(formData, "mode") || "onsite";

  const scheduledAt = timeValue(textOf(formData, "scheduledAt"));

  const candidate = {
    applicationId,
    durationMinutes: optionalNumber(textOf(formData, "durationMinutes")),
    instructions: textOf(formData, "instructions") || undefined,
    location: textOf(formData, "location") || undefined,
    mode,
    notes: textOf(formData, "notes") || undefined,
    phoneContact: textOf(formData, "phoneContact") || undefined,
    scheduledAt: scheduledAt || " ",
    title: textOf(formData, "title") || undefined,
    videoLink: textOf(formData, "videoLink") || undefined,
  };

  const decoded = await runServerEffect(
    Schema.decodeUnknownEffect(scheduleInterviewSchema)(candidate, {
      errors: "all",
    })
  );

  if (!decoded.ok) {
    return failureResponse(decoded.error, interviewLabels);
  }

  const result = await runServerEffect(
    scheduleInterview({
      actor,
      applicationId: decoded.value.applicationId,
      durationMinutes: decoded.value.durationMinutes,
      instructions: decoded.value.instructions,
      location: decoded.value.location,
      mode: decoded.value.mode,
      notes: decoded.value.notes ?? null,
      phoneContact: decoded.value.phoneContact,
      scheduledAt: decoded.value.scheduledAt,
      title: decoded.value.title,
      videoLink: decoded.value.videoLink,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, interviewLabels);
  }

  return {
    message: `Interview scheduled for ${formatManilaDateTime(decoded.value.scheduledAt)}. Reminders are queued at 24 hours and 1 hour before.`,
    ok: true,
  };
};

export const changeInterviewAction = async (event: ActionInput) => {
  const { actor } = await loadRoleHome(
    event.locals.session,
    "company_representative"
  );

  const formData = await event.request.formData();
  const scheduledAt = timeValue(textOf(formData, "scheduledAt"));
  const mode = textOf(formData, "mode");

  const candidate = {
    durationMinutes: optionalNumber(textOf(formData, "durationMinutes")),
    instructions: textOf(formData, "instructions") || undefined,
    interviewId: textOf(formData, "interviewId"),
    location: textOf(formData, "location") || undefined,
    mode: mode.length === 0 ? undefined : mode,
    phoneContact: textOf(formData, "phoneContact") || undefined,
    reason: textOf(formData, "reason"),
    scheduledAt: scheduledAt.length === 0 ? undefined : scheduledAt,
    title: textOf(formData, "title") || undefined,
    videoLink: textOf(formData, "videoLink") || undefined,
  };

  const decoded = await runServerEffect(
    Schema.decodeUnknownEffect(changeInterviewSchema)(candidate, {
      errors: "all",
    })
  );

  if (!decoded.ok) {
    return failureResponse(decoded.error, interviewLabels);
  }

  const result = await runServerEffect(
    changeInterview({
      actor,
      durationMinutes: decoded.value.durationMinutes,
      instructions: decoded.value.instructions,
      interviewId: decoded.value.interviewId,
      location: decoded.value.location,
      mode: decoded.value.mode,
      phoneContact: decoded.value.phoneContact,
      reason: decoded.value.reason,
      scheduledAt: decoded.value.scheduledAt,
      title: decoded.value.title,
      videoLink: decoded.value.videoLink,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, interviewLabels);
  }

  const previous = result.value.previousInterview;

  const current = result.value.interviews?.find(
    (round) => round.id === decoded.value.interviewId
  );

  const changes =
    previous && current
      ? [
          ["Title", previous.title ?? "Untitled", current.title ?? "Untitled"],
          [
            "Time",
            formatManilaDateTime(previous.scheduledAt),
            formatManilaDateTime(current.scheduledAt),
          ],
          [
            "Duration",
            `${String(previous.durationMinutes)} min`,
            `${String(current.durationMinutes)} min`,
          ],
        ].flatMap(([label, before, after]) =>
          before === after ? [] : [`${label} ${before} → ${after}`]
        )
      : [];

  return {
    message: [...changes, "RSVP reset and reminders replaced."].join(". "),
    ok: true,
  };
};

export const approveRescheduleAction = async (event: ActionInput) => {
  const { actor } = await loadRoleHome(
    event.locals.session,
    "company_representative"
  );

  const formData = await event.request.formData();
  const scheduledAt = timeValue(textOf(formData, "scheduledAt"));

  const candidate = {
    durationMinutes: optionalNumber(textOf(formData, "durationMinutes")),
    reason: textOf(formData, "reason") || undefined,
    requestId: textOf(formData, "requestId"),
    scheduledAt: scheduledAt.length === 0 ? undefined : scheduledAt,
  };

  const decoded = await runServerEffect(
    Schema.decodeEffect(approveInterviewRescheduleSchema)(candidate, {
      errors: "all",
    })
  );

  if (!decoded.ok) {
    return failureResponse(decoded.error, interviewLabels);
  }

  const result = await runServerEffect(
    approveInterviewReschedule({
      actor,
      durationMinutes: decoded.value.durationMinutes,
      reason: decoded.value.reason,
      requestId: decoded.value.requestId,
      scheduledAt: decoded.value.scheduledAt,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, interviewLabels);
  }

  return {
    message:
      "Reschedule approved. Both parties were notified, RSVP resets, and current reminders were replaced.",
    ok: true,
  };
};

export const proposeAlternativeAction = async (event: ActionInput) => {
  const { actor } = await loadRoleHome(
    event.locals.session,
    "company_representative"
  );

  const formData = await event.request.formData();

  const candidate = {
    durationMinutes: optionalNumber(textOf(formData, "durationMinutes")),
    reason: textOf(formData, "reason") || undefined,
    requestId: textOf(formData, "requestId"),
    scheduledAt: timeValue(textOf(formData, "scheduledAt")) || " ",
  };

  const decoded = await runServerEffect(
    Schema.decodeEffect(proposeInterviewAlternativeSchema)(candidate, {
      errors: "all",
    })
  );

  if (!decoded.ok) {
    return failureResponse(decoded.error, interviewLabels);
  }

  const result = await runServerEffect(
    proposeInterviewAlternative({
      actor,
      durationMinutes: decoded.value.durationMinutes,
      reason: decoded.value.reason,
      requestId: decoded.value.requestId,
      scheduledAt: decoded.value.scheduledAt,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, interviewLabels);
  }

  return {
    message:
      "Alternative time proposed. The original appointment stays until the student accepts it.",
    ok: true,
  };
};

export const declineRescheduleAction = async (event: ActionInput) => {
  const { actor } = await loadRoleHome(
    event.locals.session,
    "company_representative"
  );

  const formData = await event.request.formData();

  const candidate = {
    reason: textOf(formData, "reason"),
    requestId: textOf(formData, "requestId"),
  };

  const decoded = await runServerEffect(
    Schema.decodeEffect(declineInterviewRescheduleSchema)(candidate, {
      errors: "all",
    })
  );

  if (!decoded.ok) {
    return failureResponse(decoded.error, interviewLabels);
  }

  const result = await runServerEffect(
    declineInterviewReschedule({
      actor,
      reason: decoded.value.reason,
      requestId: decoded.value.requestId,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, interviewLabels);
  }

  return {
    message:
      "Reschedule declined with the reason. The original appointment stays in place.",
    ok: true,
  };
};

export const recordAttendanceAction = async (event: ActionInput) => {
  const { actor } = await loadRoleHome(
    event.locals.session,
    "company_representative"
  );

  const formData = await event.request.formData();

  const candidate = {
    interviewId: textOf(formData, "interviewId"),
    note: textOf(formData, "note") || undefined,
    outcome: textOf(formData, "outcome"),
  };

  const decoded = await runServerEffect(
    Schema.decodeUnknownEffect(recordInterviewAttendanceSchema)(candidate, {
      errors: "all",
    })
  );

  if (!decoded.ok) {
    return failureResponse(decoded.error, interviewLabels);
  }

  const result = await runServerEffect(
    recordInterviewAttendance({
      actor,
      interviewId: decoded.value.interviewId,
      note: decoded.value.note,
      outcome: decoded.value.outcome,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, interviewLabels);
  }

  return {
    message: `Interview attendance recorded as ${decoded.value.outcome}. RSVP stays separate and no automatic rejection was applied.`,
    ok: true,
  };
};

export const cancelInterviewAction = async (event: ActionInput) => {
  const { actor } = await loadRoleHome(
    event.locals.session,
    "company_representative"
  );

  const formData = await event.request.formData();

  const candidate = {
    interviewId: textOf(formData, "interviewId"),
    reason: textOf(formData, "reason"),
  };

  const decoded = await runServerEffect(
    Schema.decodeEffect(cancelInterviewSchema)(candidate, {
      errors: "all",
    })
  );

  if (!decoded.ok) {
    return failureResponse(decoded.error, interviewLabels);
  }

  const result = await runServerEffect(
    cancelInterview({
      actor,
      interviewId: decoded.value.interviewId,
      reason: decoded.value.reason,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, interviewLabels);
  }

  return {
    message:
      "Interview cancelled. Both parties were notified, open reschedule requests closed, and current reminders were cancelled.",
    ok: true,
  };
};
