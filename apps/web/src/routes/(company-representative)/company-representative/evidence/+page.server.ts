import {
  evidenceDesk,
  evidenceSubmissionSchema,
  submitEvidence,
} from "@catalyst-v2/core/verification";
import { error, fail } from "@sveltejs/kit";
import { Schema } from "effect";

import { reviewFailure } from "#lib/features/companies/verification/review-feedback.server.ts";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { readFileUpload } from "#lib/server/upload.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const evidenceLabels = {
  expiry: "expiry date",
  id: "requirement",
  image: "evidence file",
  version: "checklist version",
} as const;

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

    const upload = await readFileUpload(body.get("image"), {
      allowedTypes: null,
      maxBytes: 2_097_152,
      messages: {
        missing: "Choose an evidence file.",
        tooLarge: "The file is larger than the checklist size limit.",
      },
      required: true,
    });

    if (upload.problem !== undefined || upload.file === undefined) {
      const message = upload.problem ?? "Choose an evidence file.";

      return fail(400, {
        error: message,
        fieldErrors: { image: message },
        message,
      });
    }

    const decoded = await runServerEffect(
      Schema.decodeEffect(evidenceSubmissionSchema)({
        expiry: textOf(body, "expiry"),
        id: textOf(body, "id"),
        image: upload.file.base64,
        version: textOf(body, "version"),
      })
    );

    if (!decoded.ok) {
      return reviewFailure(decoded.error, evidenceLabels);
    }

    const result = await runServerEffect(submitEvidence(actor, decoded.value));

    if (!result.ok) {
      return reviewFailure(result.error, evidenceLabels);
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
