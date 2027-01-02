import {
  listAssignedCohorts,
  listCohortSettings,
  setAdviserCohortSettings,
} from "@catalyst-v2/core/academics";
import { fail } from "@sveltejs/kit";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const hoursOf = (value: string) => {
  const parsed = Number(value);

  return Number.isInteger(parsed) ? parsed : Number.NaN;
};

export const load = (async ({ locals }) => {
  const { actor } = await loadRoleHome(locals.session, "adviser");

  const deferred = (async () => {
    const scopeResult = await runServerEffect(listAssignedCohorts({ actor }));

    if (!scopeResult.ok) {
      return { cohorts: [], notice: diagnose(scopeResult.error).message };
    }

    const termIds = [...new Set(scopeResult.value.map((key) => key.termCode))];

    const settingsByTerm = await Promise.all(
      termIds.map(
        async (termId) =>
          await runServerEffect(listCohortSettings({ actor, termId }))
      )
    );

    const assignedPrograms = new Set(
      scopeResult.value.map((key) => `${key.programCode}::${key.termCode}`)
    );

    const rows = settingsByTerm.flatMap((result, index) =>
      result.ok
        ? result.value
            .filter((setting) =>
              assignedPrograms.has(
                `${setting.programCode}::${termIds[index] ?? ""}`
              )
            )
            .map((setting) => ({ ...setting, termId: termIds[index] ?? "" }))
        : []
    );

    const cohorts = scopeResult.value.map((key) => {
      const setting = rows.find(
        (row) =>
          row.programCode === key.programCode && row.termId === key.termCode
      );

      return {
        creditCeilingHours: setting?.creditCeilingHours ?? null,
        locked: setting !== undefined && setting.lockedAt !== null,
        overrideJustification: setting?.overrideJustification ?? "",
        pefThresholdHours: setting?.pefThresholdHours ?? null,
        programCode: key.programCode,
        programId: key.programCode,
        requiredHours: setting?.requiredHours ?? null,
        termCode: key.termCode,
        termId: key.termCode,
      };
    });

    return { cohorts, notice: null };
  })();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  saveLimits: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");
    const formData = await request.formData();

    const programId = textOf(formData, "programId");
    const termId = textOf(formData, "termId");
    const pefThresholdHours = hoursOf(textOf(formData, "pefThresholdHours"));
    const rawCeiling = textOf(formData, "creditCeilingHours");
    const creditCeilingHours = rawCeiling === "" ? null : hoursOf(rawCeiling);
    const overrideJustification = textOf(formData, "overrideJustification");

    const emptyFieldErrors: Record<string, string> = {};

    if (
      programId === "" ||
      termId === "" ||
      !Number.isInteger(pefThresholdHours) ||
      (creditCeilingHours !== null && !Number.isInteger(creditCeilingHours))
    ) {
      return fail(400, {
        error:
          "Enter whole hours for the PEF threshold and the applicable credit ceiling.",
        fieldErrors: emptyFieldErrors,
      });
    }

    const result = await runServerEffect(
      setAdviserCohortSettings({
        actor,
        creditCeilingHours,
        overrideJustification:
          overrideJustification === "" ? null : overrideJustification,
        pefThresholdHours,
        programId,
        termId,
      })
    );

    if (!result.ok) {
      const failure = diagnose(result.error);

      return fail(failure.status ?? 500, {
        error: failure.message,
        fieldErrors: failure.fieldErrors ?? emptyFieldErrors,
      });
    }

    return {
      saved: true,
      setting: {
        creditCeilingHours: result.value.creditCeilingHours,
        pefThresholdHours: result.value.pefThresholdHours,
        programCode: result.value.programCode,
        requiredHours: result.value.requiredHours,
        termCode: result.value.termCode,
      },
    };
  },
} satisfies Actions;
