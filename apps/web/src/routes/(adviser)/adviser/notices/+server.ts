import { error } from "@sveltejs/kit";
import { z } from "zod";

import {
  listOwnNoticesFor,
  readOwnNoticeCounts,
} from "#lib/server/ojt/notices.server.js";
import { adviserActor } from "@/routes/(adviser)/adviser/adviser-request.server.js";

import type { RequestHandler } from "./$types";

const failureSchema = z.object({ message: z.string() });

export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await adviserActor(locals);

  if (url.searchParams.get("assignment") !== actor.assignmentId) {
    error(403, "The active role changed. Reopen Adviser Home.");
  }

  const [notices, counts] = await Promise.all([
    listOwnNoticesFor({ actor, limit: 5 }),
    readOwnNoticeCounts({ actor }),
  ]);

  if ("failure" in notices) {
    const parsed = failureSchema.safeParse(notices.failure);

    error(
      500,
      parsed.success ? parsed.data.message : "The notices are not available."
    );
  }

  if ("failure" in counts) {
    const parsed = failureSchema.safeParse(counts.failure);

    error(
      500,
      parsed.success ? parsed.data.message : "The notices are not available."
    );
  }

  return Response.json(
    { notices: notices.value, unread: counts.value.unread },
    { headers: { "cache-control": "private, no-store" } }
  );
};
