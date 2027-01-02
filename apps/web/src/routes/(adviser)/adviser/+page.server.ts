import {
  staffBroadcasts,
  createExternalRegistrationService,
  readAdviserQueue,
} from "@catalyst-v2/core/placements";
import { fail } from "@sveltejs/kit";
import { Schema, Result } from "effect";

import {
  loadRoleHome,
  summaryOf,
} from "#lib/features/role-home/role-home.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const registration = createExternalRegistrationService();

export const load = (async ({ locals }) => {
  const { account, actor } = await loadRoleHome(locals.session, "adviser");

  const deferred = (async () => {
    const result = await runServerEffect(readAdviserQueue({ actor, limit: 5 }));

    const summary = summaryOf(
      result.ok
        ? {
            ok: true as const,
            value: {
              counts: result.value.counts,
              narratives: result.value.narratives.slice(0, 5).map((row) => ({
                companyName: row.companyName,
                studentName: row.studentName,
                submittedAt: row.submittedAt,
              })),
              war: result.value.war.slice(0, 5).map((row) => ({
                studentName: row.studentName,
                weekNumber: row.weekNumber,
                weekStart: row.weekStart,
              })),
            },
          }
        : result,
      (queue) => queue.counts.war === 0 && queue.counts.narratives === 0
    );

    const reviews = await runServerEffect(registration.reviews(actor));

    const notices = await runServerEffect(staffBroadcasts(actor));

    return {
      notices: notices.ok ? notices.value : null,
      summary,
      reviews: reviews.ok ? reviews.value : null,
    };
  })();

  return { account, deferred };
}) satisfies PageServerLoad;

export const actions = {
  approveExternal: async ({ locals, request }) => {
    const { actor } = await loadRoleHome(locals.session, "adviser");

    const body = await request.formData();

    const decoded = Schema.decodeUnknownResult(Schema.NonEmptyString)(
      body.get("requestId")
    );

    if (Result.isFailure(decoded)) {
      return fail(400, { message: "Choose a request to review." });
    }

    const result = await runServerEffect(
      registration.approveRequest({ actor, requestId: decoded.success })
    );

    if (!result.ok) {
      return fail(409, {
        message:
          "This request could not be approved. Refresh the review queue and check the evidence.",
      });
    }

    return { approved: result.value };
  },
} satisfies Actions;
