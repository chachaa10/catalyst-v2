import { verifyCorrectionEmail } from "@catalyst-v2/core/requests";
import { fail } from "@sveltejs/kit";
import type { Actions, ServerLoad } from "@sveltejs/kit";

import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

const invalidMessage =
  "This email verification link is invalid or expired. Ask your authorized reviewer to send a new link.";

export const load: ServerLoad = ({ url }) => ({
  token: url.searchParams.get("token") ?? "",
});

export const actions = {
  default: async ({ request }) => {
    const formData = await request.formData();
    const token = textOf(formData, "token");

    if (token.length === 0) {
      return fail(400, { error: invalidMessage, verified: false });
    }

    const result = await runServerEffect(verifyCorrectionEmail({ token }));

    if (!result.ok) {
      return fail(500, {
        error: "The email address could not be verified. Try again later.",
        verified: false,
      });
    }

    if (!result.value) {
      return fail(400, { error: invalidMessage, verified: false });
    }

    return { error: undefined, verified: true };
  },
} satisfies Actions;
