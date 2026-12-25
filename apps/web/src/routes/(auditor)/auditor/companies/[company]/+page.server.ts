import {
  archiveBlockerLabels,
  archiveCompany,
  archiveCompanySchema,
  companyEvidenceGapMessage,
  companyLifecycleStateLabels,
  getCompanyLifecycle,
  restoreCompany,
  restoreCompanySchema,
} from "@catalyst-v2/core/organizations";
import { error, fail } from "@sveltejs/kit";
import { Option, Schema } from "effect";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const actionLabels = new Map<string, string>([
  ["company.archive", "Company archived"],
  ["company.decide", "Company decision recorded"],
  ["company.restore", "Company restored"],
  ["company.restore.complete", "Restoration evidence approved"],
  ["company.signup", "Company registered"],
]);

const actionLabel = (action: string) => {
  const known = actionLabels.get(action);

  if (known !== undefined) {
    return known;
  }

  const last = action.split(".").at(-1) ?? action;

  return `${last.charAt(0).toUpperCase()}${last.slice(1).replaceAll("_", " ")}`;
};

const failureResult = (cause: unknown) => {
  const failure = diagnose(cause);

  return fail(failure.status ?? 500, { error: failure.message });
};

export const load = (async ({ locals, params }) => {
  const { account, actor } = await loadRoleHome(locals.session, "auditor");

  const result = await runServerEffect(
    getCompanyLifecycle({ actor, companyId: params.company })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    error(failure.status ?? 500, failure.message);
  }

  const company = result.value;

  return {
    account,
    blockerLabels: archiveBlockerLabels,
    company: {
      ...company,
      evidenceGaps: company.evidenceGaps.map((gap) => ({
        ...gap,
        message: companyEvidenceGapMessage(gap),
      })),
      history: company.history.map((row) => ({
        ...row,
        actionLabel: actionLabel(row.action),
      })),
    },
    statusLabels: companyLifecycleStateLabels,
  };
}) satisfies PageServerLoad;

export const actions = {
  archive: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();

    const parsed = Schema.decodeOption(archiveCompanySchema)({
      companyId: params.company,
      reason: textOf(body, "reason"),
    });

    if (Option.isNone(parsed)) {
      return fail(400, {
        error: "Write the reason to archive this company.",
      });
    }

    const result = await runServerEffect(
      archiveCompany({
        actor,
        companyId: parsed.value.companyId,
        reason: parsed.value.reason,
      })
    );

    if (!result.ok) {
      console.error(result.error);

      return failureResult(result.error);
    }

    return {
      message: `${result.value.name} is archived. It is hidden from discovery and new registration choices while authorized history stays available.`,
      ok: true,
    };
  },
  restore: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(locals.session, "auditor");
    const body = await request.formData();

    const parsed = Schema.decodeOption(restoreCompanySchema)({
      companyId: params.company,
      reason: textOf(body, "reason"),
    });

    if (Option.isNone(parsed)) {
      return fail(400, {
        error: "Write the reason to restore this company.",
      });
    }

    const result = await runServerEffect(
      restoreCompany({
        actor,
        companyId: parsed.value.companyId,
        reason: parsed.value.reason,
      })
    );

    if (!result.ok) {
      console.error(result.error);

      return failureResult(result.error);
    }

    const { approvalReused, company, requestedEvidence } = result.value;

    if (approvalReused) {
      return {
        message: `${company.name} is restored to Verified. The previous approval is reused because all applicable evidence is valid.`,
        ok: true,
      };
    }

    if (requestedEvidence.length > 0) {
      return {
        message: `${company.name} is restored to Needs revision. Requested ${requestedEvidence
          .map((gap) => `${gap.name} (${gap.reason})`)
          .join(", ")}. Separate restrictions remain in place.`,
        ok: true,
      };
    }

    return {
      message: `${company.name} is restored to ${companyLifecycleStateLabels[company.status]}. Separate restrictions remain in place.`,
      ok: true,
    };
  },
} satisfies Actions;
