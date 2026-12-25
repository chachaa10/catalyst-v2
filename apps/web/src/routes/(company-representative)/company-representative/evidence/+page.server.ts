import { Buffer } from "node:buffer";

import { evidenceDesk, submitEvidence } from "@catalyst-v2/core/verification";
import { error, fail } from "@sveltejs/kit";

import { reviewFailure } from "#lib/features/company/verification/review-feedback.server.ts";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const { actor, account } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const result = await runServerEffect(evidenceDesk(actor));

  if (!result.ok) {
    console.error(result.error);
    error(500, "Could not load evidence renewals.");
  }

  if (!result.value) {
    error(403, "Evidence renewals are unavailable for this account.");
  }

  return { account, desk: result.value };
}) satisfies PageServerLoad;

export const actions = {
  submit: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const body = await request.formData();
    const image = body.get("image");

    if (!(image instanceof File) || image.size === 0) {
      const message = "Choose an evidence file.";

      return fail(400, {
        error: message,
        fieldErrors: { image: message },
        message,
      });
    }

    if (image.size > 2_097_152) {
      const message = "The file is larger than the checklist size limit.";

      return fail(400, {
        error: message,
        fieldErrors: { image: message },
        message,
      });
    }

    const result = await runServerEffect(
      submitEvidence(actor, {
        expiry: textOf(body, "expiry"),
        id: textOf(body, "id"),
        image: Buffer.from(await image.arrayBuffer()).toString("base64"),
        version: textOf(body, "version"),
      })
    );

    if (!result.ok) {
      return reviewFailure(result.error);
    }

    if (result.value === null) {
      const message =
        "Check the checklist version, allowed format, size limit and future expiry date. Returned evidence can be resubmitted with a replacement file.";

      return fail(400, { error: message, fieldErrors: {}, message });
    }

    return {
      message: `Submitted evidence for ${
        result.value.ruleName
      } version ${String(result.value.ruleVersion)}: ${
        result.value.reference
      } revision ${String(
        result.value.revision
      )}. The Company Auditor will review it.`,
      ok: true,
    };
  },
} satisfies Actions;
