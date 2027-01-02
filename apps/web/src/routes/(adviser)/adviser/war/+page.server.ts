import {
  decideWar,
  decideWarBatch,
  decideWarBatchFormSchema,
  decideWarSchema,
  reopenWar,
  reopenWarFormSchema,
} from "@catalyst-v2/core/ojt-records";
import { Schema } from "effect";

import { formatAdviserDate } from "#lib/features/adviser/work-records.ts";
import { toManilaDateInput } from "#lib/features/ojt/manila.js";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import {
  failureOf,
  formValuesOf,
  targetOf,
  warBatchLabels,
  warDecideLabels,
  warReopenLabels,
} from "#lib/server/adviser/forms.server.ts";
import { loadAdviserWarQueue } from "#lib/server/adviser/work-records.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const weekLabelOf = (value: string) => {
  const date = toManilaDateInput(value);

  if (date.length === 0) {
    return "the reported week";
  }

  return `the week starting ${formatAdviserDate(date)}`;
};

export const load = (async ({ locals, url }) => {
  const { account, actor } = await loadRoleHome(locals.session, "adviser");

  const deferred = (async () => await loadAdviserWarQueue(actor, url))();

  return {
    account,
    deferred,
  };
}) satisfies PageServerLoad;

export const actions = {
  decide: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();
    const target = targetOf(formData, "submissionId");

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(decideWarSchema, { errors: "all" })(
        formValuesOf(formData)
      )
    );

    if (!decoded.ok) {
      return failureOf(decoded.error, "decide", warDecideLabels, target);
    }

    const result = await runServerEffect(
      decideWar({
        actor,
        decision: decoded.value.decision,
        ...(decoded.value.reason === undefined
          ? undefined
          : { reason: decoded.value.reason }),
        ...(decoded.value.recordedMinutes === undefined
          ? undefined
          : { recordedMinutes: decoded.value.recordedMinutes }),
        submissionId: decoded.value.submissionId,
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "decide", warDecideLabels, target);
    }

    const report = result.value;

    const message =
      decoded.value.decision === "return"
        ? `Returned the weekly report for ${report.studentName}, ${weekLabelOf(report.weekStart)}, for correction.`
        : `Recorded the weekly report for ${report.studentName}, ${weekLabelOf(report.weekStart)}, with ${report.recordedMinutes ?? 0} credited minutes.`;

    return {
      action: "decide",
      details: [],
      message,
      target: report.id,
    };
  },
  decideBatch: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();
    const values = formValuesOf(formData);

    const submissionIds = formData
      .getAll("submissionIds")
      .filter((value): value is string => typeof value === "string");

    const recordedMinutes = Object.fromEntries(
      Object.entries(values)
        .filter(([key]) => key.startsWith("recordedMinutes_"))
        .map(([key, value]) => [key.slice("recordedMinutes_".length), value])
    );

    const raw = {
      ...Object.fromEntries(
        Object.entries(values).filter(
          ([key]) => !key.startsWith("recordedMinutes_")
        )
      ),
      ...(Object.keys(recordedMinutes).length > 0
        ? { recordedMinutes }
        : undefined),
      submissionIds,
    };

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(decideWarBatchFormSchema, { errors: "all" })(
        raw
      )
    );

    if (!decoded.ok) {
      return failureOf(decoded.error, "decideBatch", warBatchLabels);
    }

    const result = await runServerEffect(
      decideWarBatch({
        actor,
        decision: decoded.value.decision,
        ...(decoded.value.reason === undefined
          ? undefined
          : { reason: decoded.value.reason }),
        ...(decoded.value.recordedMinutes === undefined
          ? undefined
          : { recordedMinutes: decoded.value.recordedMinutes }),
        submissionIds: decoded.value.submissionIds,
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "decideBatch", warBatchLabels);
    }

    const recorded = result.value.filter(
      (report) => report.status === "recorded"
    ).length;

    const returned = result.value.filter(
      (report) => report.status === "returned"
    ).length;

    const details = result.value
      .filter((report) => report.status === "returned")
      .map(
        (report) =>
          `${report.studentName}, ${weekLabelOf(report.weekStart)}: returned for correction${report.returnReason === null || report.returnReason.length === 0 ? "" : ` — ${report.returnReason}`}`
      );

    return {
      action: "decideBatch",
      details,
      message: `Reviewed ${result.value.length} weekly report${result.value.length === 1 ? "" : "s"}: ${recorded} recorded and ${returned} returned for correction.`,
      target: "",
    };
  },
  reopen: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();
    const target = targetOf(formData, "submissionId");

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(reopenWarFormSchema, { errors: "all" })(
        formValuesOf(formData)
      )
    );

    if (!decoded.ok) {
      return failureOf(decoded.error, "reopen", warReopenLabels, target);
    }

    const result = await runServerEffect(
      reopenWar({
        actor,
        reason: decoded.value.reason,
        submissionId: decoded.value.submissionId,
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "reopen", warReopenLabels, target);
    }

    const report = result.value;

    return {
      action: "reopen",
      details: [],
      message: `Reopened the weekly report for ${report.studentName}, ${weekLabelOf(report.weekStart)}. A new draft revision is open for the student to update and sign again.`,
      target: report.id,
    };
  },
} satisfies Actions;
