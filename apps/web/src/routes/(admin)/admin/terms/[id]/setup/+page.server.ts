import { getTerm, listTerms } from "@catalyst-v2/core/academics";
import {
  listCohortSettings,
  lockCohortSettings,
  setRequiredHours,
} from "@core/modules/academics/application/cohort-settings";
import { CohortError } from "@core/modules/academics/application/errors/cohort-errors";
import {
  copyTerm,
  previewTermCopy,
} from "@core/modules/academics/application/term-copy";
import {
  overrideTermState,
  scheduleTermTransitions,
} from "@core/modules/academics/application/term-scheduler";
import { withCohortSettingsRepository } from "@core/modules/academics/persistence/prisma-cohort-settings-repository";
import { fail, redirect } from "@sveltejs/kit";

import { cohortLockLabel } from "#lib/admin/terms-presentation.ts";
import type { ReadResult } from "#lib/server/admin-load.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { humanizeError } from "#lib/server/error-message.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

interface CohortSettingFact {
  creditCeilingHours: number | null;
  id: string;
  locked: boolean;
  lockLabel: string;
  overrideJustification: string | null;
  pefThresholdHours: number;
  programCode: string;
  programId: string;
  requiredHours: number;
}

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const [termResult, cohortResult, termsResult] = await Promise.all([
    runServerEffect(getTerm({ actor, id: params.id })),
    runServerEffect(
      withCohortSettingsRepository(
        listCohortSettings({ actor, termId: params.id })
      )
    ),
    runServerEffect(listTerms({ actor, search: "", state: "planned" })),
  ]);

  const term: ReadResult<{
    code: string;
    id: string;
    name: string;
    state: string;
  }> =
    termResult.ok && termResult.value !== null
      ? {
          ok: true,
          value: {
            code: termResult.value.code,
            id: termResult.value.id,
            name: termResult.value.name,
            state: termResult.value.state,
          },
        }
      : { message: "Term not found.", ok: false };

  const cohortSettings: CohortSettingFact[] = cohortResult.ok
    ? cohortResult.value.map((setting) => ({
        creditCeilingHours: setting.creditCeilingHours,
        id: setting.id,
        locked: setting.lockedAt !== null,
        lockLabel: cohortLockLabel(setting.lockedAt !== null),
        overrideJustification: setting.overrideJustification,
        pefThresholdHours: setting.pefThresholdHours,
        programCode: setting.programCode,
        programId: setting.programId,
        requiredHours: setting.requiredHours,
      }))
    : [];

  return {
    cohortSettings,
    term,
    upcomingTerms: termsResult.ok
      ? termsResult.value
          .filter((row) => row.id !== params.id)
          .map((row) => ({ label: `${row.name} (${row.code})`, value: row.id }))
      : [],
  };
}) satisfies PageServerLoad;

const cohortFailure = (cause: unknown) => {
  const fieldErrors =
    cause instanceof CohortError && cause.fields !== undefined
      ? Object.fromEntries(
          cause.fields.map((issue) => [issue.field, issue.message])
        )
      : {};

  return fail(400, {
    error: humanizeError(cause),
    fieldErrors,
  });
};

export const actions = {
  schedule: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();
    const activate = textOf(formData, "autoActivateAt");
    const close = textOf(formData, "autoCloseAt");

    const result = await runServerEffect(
      withCohortSettingsRepository(
        scheduleTermTransitions({
          actor,
          autoActivateAt: activate === "" ? null : activate,
          autoCloseAt: close === "" ? null : close,
          termId: params.id,
        })
      )
    );

    if (!result.ok) {
      return cohortFailure(result.error);
    }

    setFlash(
      cookies,
      `Term ${result.value.name} (${result.value.code}) transition schedule saved.`,
      {
        changes: [
          `Automatic activation: ${result.value.autoActivateAt?.toISOString() ?? "not set"}`,
          `Automatic closure: ${result.value.autoCloseAt?.toISOString() ?? "not set"}`,
        ],
        title: "Term schedule saved",
      }
    );

    return redirect(307, `/admin/terms/${params.id}/setup`);
  },
  lock: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const result = await runServerEffect(
      withCohortSettingsRepository(
        lockCohortSettings({ actor, termId: params.id })
      )
    );

    if (!result.ok) {
      return cohortFailure(result.error);
    }

    setFlash(
      cookies,
      `${result.value.length} cohort setting${result.value.length === 1 ? "" : "s"} locked before term start. Required hours, PEF eligibility hours and credit ceiling are frozen together.`,
      {
        changes: result.value.map(
          (setting) =>
            `${setting.programCode}: PEF ${setting.pefThresholdHours}, required ${setting.requiredHours}, ceiling ${setting.creditCeilingHours ?? "none"}`
        ),
        title: "Cohort hours locked",
      }
    );

    return redirect(307, `/admin/terms/${params.id}/setup`);
  },
  override: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();
    const state = textOf(formData, "state");
    const note = textOf(formData, "note");

    if (state !== "active" && state !== "closed") {
      return fail(400, {
        error: "Choose whether to activate or close the term.",
        fieldErrors: { state: "Choose whether to activate or close the term." },
      });
    }

    const result = await runServerEffect(
      withCohortSettingsRepository(
        overrideTermState({ actor, note, state, termId: params.id })
      )
    );

    if (!result.ok) {
      return cohortFailure(result.error);
    }

    setFlash(
      cookies,
      `Manual term override applied. ${result.value.activated.length} term activated, ${result.value.closed.length} term closed.`,
      {
        changes: [
          `Activated: ${result.value.activated.join(", ") || "none"}`,
          `Closed: ${result.value.closed.join(", ") || "none"}`,
          `Cohort settings locked: ${result.value.lockedSettings}`,
        ],
        title: "Term state overridden",
      }
    );

    return redirect(307, `/admin/terms/${params.id}/setup`);
  },
  setRequiredHours: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();
    const programId = textOf(formData, "programId");
    const rawHours = textOf(formData, "requiredHours");

    if (!/^\d+$/u.test(rawHours)) {
      return fail(400, {
        error: "Enter required OJT hours as a positive whole number.",
        fieldErrors: {
          requiredHours: "Enter required OJT hours as a positive whole number.",
        },
      });
    }

    const result = await runServerEffect(
      withCohortSettingsRepository(
        setRequiredHours({
          actor,
          programId,
          requiredHours: Number(rawHours),
          termId: params.id,
        })
      )
    );

    if (!result.ok) {
      return cohortFailure(result.error);
    }

    setFlash(
      cookies,
      `${result.value.programCode} required OJT hours set to ${result.value.requiredHours}.`,
      {
        changes: [
          `Required hours: ${result.value.requiredHours}`,
          `PEF eligibility hours: ${result.value.pefThresholdHours}`,
          `Credit ceiling: ${result.value.creditCeilingHours ?? "none"}`,
        ],
        title: "Required hours saved",
      }
    );

    return redirect(307, `/admin/terms/${params.id}/setup`);
  },
  copyPreview: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();
    const targetTermId = textOf(formData, "targetTermId");

    const result = await runServerEffect(
      withCohortSettingsRepository(
        previewTermCopy({
          actor,
          sourceTermId: params.id,
          targetTermId,
        })
      )
    );

    if (!result.ok) {
      return cohortFailure(result.error);
    }

    return { copyPreview: result.value };
  },
  copy: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();
    const targetTermId = textOf(formData, "targetTermId");

    const result = await runServerEffect(
      withCohortSettingsRepository(
        copyTerm({
          actor,
          sourceTermId: params.id,
          targetTermId,
        })
      )
    );

    if (!result.ok) {
      return cohortFailure(result.error);
    }

    setFlash(
      cookies,
      `Copied ${result.value.copiedSettings} cohort setting(s) and ${result.value.copiedSections} section(s) into the upcoming term. No people, enrollments, assignments or internship records were copied.`,
      {
        changes: [
          `Cohort settings: ${result.value.copiedSettings}`,
          `Sections: ${result.value.copiedSections}`,
        ],
        link: {
          href: `/admin/terms/${targetTermId}`,
          label: "View copied term",
        },
        title: "Term setup copied",
      }
    );

    return redirect(307, `/admin/terms/${targetTermId}`);
  },
} satisfies Actions;
