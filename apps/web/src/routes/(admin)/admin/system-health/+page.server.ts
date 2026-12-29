import { readSystemHealth } from "@catalyst-v2/core/notifications";
import { error } from "@sveltejs/kit";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ parent }) => {
  const { actor } = await parent();
  const result = await runServerEffect(readSystemHealth(actor));

  if (!result.ok) {
    const detail = diagnose(result.error);
    error(detail.status ?? 500, detail.message);
  }

  return { health: result.value };
};
