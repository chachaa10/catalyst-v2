import {
  decideWar,
  decideWarBatch,
  listWarQueue,
  reopenWar,
} from "@catalyst-v2/core/ojt-records";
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
  });
};

export const load = (async ({ locals }) => {
  const { account, actor } = await loadRoleHome(locals.session, "adviser");
  const result = await runServerEffect(listWarQueue({ actor }));

  return {
    account,
    error: result.ok ? null : diagnose(result.error).message,
    rows: result.ok ? result.value : [],
  };
}) satisfies PageServerLoad;

export const actions = {
  decide: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();

    const decision =
      textOf(formData, "decision") === "return" ? "return" : "record";

    const submissionId = textOf(formData, "submissionId");
    const recordedRaw = textOf(formData, "recordedMinutes");

    const recordedMinutes =
      recordedRaw.length === 0 ? null : Number(recordedRaw);

    const result = await runServerEffect(
      decideWar({
        actor,
        decision,
        reason: optionalTextOf(formData, "reason"),
        recordedMinutes: decision === "record" ? recordedMinutes : null,
        submissionId,
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "decide");
    }

    const outcome =
      decision === "return"
        ? "returned"
        : `recorded with ${result.value.recordedMinutes ?? 0} credited minutes`;

    return {
      action: "decide",
      message: `Report ${submissionId} was ${outcome}.`,
    };
  },
  decideBatch: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();

    const decision =
      textOf(formData, "decision") === "return" ? "return" : "record";

    const submissionIds = formData
      .getAll("submissionIds")
      .filter((value): value is string => typeof value === "string");

    const result = await runServerEffect(
      decideWarBatch({
        actor,
        decision,
        reason: optionalTextOf(formData, "reason"),
        submissionIds,
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "decideBatch");
    }

    return {
      action: "decideBatch",
      message: `${result.value.length} report${result.value.length === 1 ? "" : "s"} ${decision === "return" ? "returned" : "recorded"}.`,
    };
  },
  reopen: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();
    const submissionId = textOf(formData, "submissionId");

    const result = await runServerEffect(
      reopenWar({
        actor,
        reason: textOf(formData, "reason"),
        submissionId,
      })
    );

    if (!result.ok) {
      return failureOf(result.error, "reopen");
    }

    return {
      action: "reopen",
      message: `Report ${submissionId} was reopened with a new draft revision.`,
    };
  },
} satisfies Actions;
