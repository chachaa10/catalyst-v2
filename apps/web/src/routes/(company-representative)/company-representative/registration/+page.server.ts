import {
  registrationDesk,
  registrationLabels,
  registrationSubmissionSchema,
  saveRegistration,
} from "@catalyst-v2/core/verification";
import { error, fail } from "@sveltejs/kit";
import { Schema } from "effect";

import { reviewFailure } from "#lib/features/companies/verification/review-feedback.server.ts";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { readImageUpload } from "#lib/server/upload.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals, url }) => {
  const { actor, account } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const result = await runServerEffect(
    registrationDesk(actor, url.searchParams.get("search") ?? "")
  );

  if (!result.ok) {
    console.error(result.error);
    error(500, "Could not load registration.");
  }

  if (!result.value) {
    error(403, "Registration is unavailable.");
  }

  return { account, desk: result.value, labels: registrationLabels };
}) satisfies PageServerLoad;

const failureForm = (cause: unknown) =>
  reviewFailure(cause, registrationLabels);

export const actions = {
  default: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const body = await request.formData();

    const fields = Object.fromEntries(
      Object.keys(registrationLabels).map((key) => [key, textOf(body, key)])
    );

    const fieldErrors: Record<string, string> = {};

    const uploads = await Promise.all(
      (["business", "authority"] as const).map(async (key) => ({
        key,
        upload: await readImageUpload(body.get(key), {
          acceptedTypes: ["image/jpeg"],
          maxBytes: 1_200_000,
          messages: {
            type: "Choose a JPEG image up to 1.2 MB.",
            tooLarge: "Choose a JPEG image up to 1.2 MB.",
          },
        }),
      }))
    );

    for (const { key, upload } of uploads) {
      if (upload.problem !== undefined) {
        fieldErrors[key] = upload.problem;
      } else if (upload.file !== undefined) {
        fields[key] = upload.file.base64;
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      const message = "Choose JPEG evidence up to 1.2 MB per file.";

      return fail(400, { error: message, fieldErrors, message });
    }

    const draft = body.get("intent") === "draft";

    const decoded = await runServerEffect(
      Schema.decodeEffect(registrationSubmissionSchema)({
        fields,
        draft,
        declared: body.has("declare"),
        reference: textOf(body, "reference"),
        revision: Number(body.get("revision")),
        search: textOf(body, "search"),
      })
    );

    if (!decoded.ok) {
      return failureForm(decoded.error);
    }

    const result = await runServerEffect(
      saveRegistration(actor, decoded.value)
    );

    if (!result.ok) {
      return failureForm(result.error);
    }

    if (result.value === null) {
      const message =
        "Check the company search, required details and declaration. Replace each returned item. Use valid JPEG images up to 4 megapixels.";

      return fail(400, { error: message, fieldErrors: {}, message });
    }

    return {
      message: draft
        ? "Private draft saved. No one has been notified."
        : `Submitted for combined review: ${result.value}`,
      ok: true,
    };
  },
} satisfies Actions;
