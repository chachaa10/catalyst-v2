import { Buffer } from "node:buffer";

import {
  authorityDesk,
  authorityEmailVerificationSchema,
  authorityRequestSchema,
  issueAuthorityEmail,
  requestAuthority,
} from "@catalyst-v2/core/verification";
import { error, fail } from "@sveltejs/kit";
import { Option, Schema } from "effect";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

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
      const decoded = Schema.decodeOption(authorityEmailVerificationSchema)({
        address: textOf(body, "address"),
      });

      if (Option.isNone(decoded)) {
        return fail(400, {
          message:
            "Check the new email address and wait one minute before retrying.",
        });
      }

      const to = decoded.value.address.toLowerCase();
      const issued = await runServerEffect(issueAuthorityEmail(actor, to));

      if (!issued.ok || issued.value === null) {
        return fail(400, {
          message:
            "Check the new email address and wait one minute before retrying.",
        });
      }

      return {
        message: `Code sent to ${to}. Select Account email and enter this address as the proposed value with your code within 15 minutes.`,
      };
    }

    const file = body.get("evidence");

    if (
      !(file instanceof File) ||
      file.type !== "image/jpeg" ||
      file.size > 1_200_000 ||
      file.size === 0
    ) {
      return fail(400, { message: "Choose a JPEG file up to 1.2 MB." });
    }

    const decoded = Schema.decodeUnknownOption(authorityRequestSchema)({
      company: textOf(body, "company"),
      evidence: Buffer.from(await file.arrayBuffer()).toString("base64"),
      field: textOf(body, "field"),
      proof: textOf(body, "proof"),
      reason: textOf(body, "reason"),
      value: textOf(body, "value"),
    });

    if (Option.isNone(decoded)) {
      return fail(400, {
        message:
          "Check the evidence, reason and company status. The request was not saved.",
      });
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
      console.error(result.error);

      return fail(500, { message: "Could not save the request. Try again." });
    }

    if (result.value === null) {
      return fail(409, {
        message:
          "Check the evidence, reason and company status. The request was not saved.",
      });
    }

    return {
      message: `Submitted for Auditor review: ${result.value}. Approved details remain in effect.`,
    };
  },
} satisfies Actions;
