import { createTerm, createTermSchema } from "@catalyst-v2/core/academics";
import { redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import { failWith, formRecord } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions } from "./$types";

export const actions = {
  default: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(createTermSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      createTerm({
        actor,
        code: decoded.value.code,
        endsAt: decoded.value.endsAt,
        name: decoded.value.name,
        startsAt: decoded.value.startsAt,
        state: decoded.value.state ?? "planned",
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Term created.");

    return redirect(307, "/admin/terms");
  },
} satisfies Actions;
