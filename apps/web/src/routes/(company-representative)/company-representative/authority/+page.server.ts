import {
  authorityDesk,
  authorityEmailVerificationSchema,
  authorityRequestSchema,
  issueAuthorityEmail,
  requestAuthority,
} from "@catalyst-v2/core/verification";
import { error, fail } from "@sveltejs/kit";
import { Schema } from "effect";

import { reviewFailure } from "#lib/features/companies/verification/review-feedback.server.ts";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { readImageUpload } from "#lib/server/upload.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const authorityLabels = {
  address: "new account email",
  company: "company",
  evidence: "supporting evidence",
  field: "detail to correct",
  proof: "verification code",
  reason: "reason",
  value: "proposed value",
} as const;

export const load = (async ({ locals, url }) => {
  const { actor, account } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const query = url.searchParams.get("search") ?? "";
  const result = await runServerEffect(authorityDesk(actor, query));

  if (!result.ok) {
    console.error(result.error);
    error(500, "Could not load company requests.");
  }

  if (!result.value) {
    error(403, "Company requests are unavailable.");
  }

  return { account, query, hosts: result.value };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const body = await request.formData();

    if (body.get("intent") === "verify") {
      const decoded = await runServerEffect(
        Schema.decodeEffect(authorityEmailVerificationSchema)({
          address: textOf(body, "address"),
        })
      );

      if (!decoded.ok) {
        return reviewFailure(decoded.error, authorityLabels);
      }

      const to = decoded.value.address.toLowerCase();
      const issued = await runServerEffect(issueAuthorityEmail(actor, to));

      if (!issued.ok) {
        return reviewFailure(issued.error, authorityLabels);
      }

      if (issued.value === null) {
        const message =
          "Check the new email address and wait one minute before retrying.";

        return fail(400, {
          error: message,
          fieldErrors: { address: message },
          message,
        });
      }

      return {
        message: `Code sent to ${to}. Select Account email and enter this address as the proposed value with your code within 15 minutes.`,
        ok: true,
      };
    }

    const upload = await readImageUpload(body.get("evidence"), {
      acceptedTypes: ["image/jpeg"],
      maxBytes: 1_200_000,
      messages: {
        missing: "Choose a JPEG file up to 1.2 MB.",
        tooLarge: "Choose a JPEG file up to 1.2 MB.",
        type: "Choose a JPEG file up to 1.2 MB.",
      },
      required: true,
    });

    if (upload.problem !== undefined || upload.file === undefined) {
      const message = upload.problem ?? "Choose a JPEG file up to 1.2 MB.";

      return fail(400, {
        error: message,
        fieldErrors: { evidence: message },
        message,
      });
    }

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(authorityRequestSchema)({
        company: textOf(body, "company"),
        evidence: upload.file.base64,
        field: textOf(body, "field"),
        proof: textOf(body, "proof"),
        reason: textOf(body, "reason"),
        value: textOf(body, "value"),
      })
    );

    if (!decoded.ok) {
      return reviewFailure(decoded.error, authorityLabels);
    }

    const result = await runServerEffect(
      requestAuthority(actor, {
        company: decoded.value.company,
        evidence: decoded.value.evidence,
        field: decoded.value.field,
        proof: decoded.value.proof ?? "",
        reason: decoded.value.reason,
        value: decoded.value.value,
      })
    );

    if (!result.ok) {
      return reviewFailure(result.error, authorityLabels);
    }

    if (result.value === null) {
      const message =
        "Check the evidence, reason and company status. The request was not saved.";

      return fail(409, { error: message, fieldErrors: {}, message });
    }

    return {
      message: `Submitted for Auditor review: ${result.value}. Approved details remain in effect.`,
      ok: true,
    };
  },
} satisfies Actions;
