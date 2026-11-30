import { expireOffers } from "@catalyst-v2/core/applications";
import {
  deliverNoticeOutbox,
  sendQueuedNotices,
  retryNotice,
} from "@catalyst-v2/core/notifications";
import { readAdminHome } from "@catalyst-v2/core/reporting";
import { error, fail } from "@sveltejs/kit";
import { Effect } from "effect";
import { superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { adminSetupChecks, nextAdminAction } from "#lib/admin/home.js";
import { feedback, fill } from "#lib/feedback/register.js";
import { loadAdminActor } from "#lib/server/admin-actor.js";
import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { readAdminSetup } from "#lib/server/admin/setup-facts.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import { loadCan, requirePermission } from "#lib/server/permission.js";

import type { Actions, PageServerLoad } from "./$types";
import { resendNoticeSchema } from "./schema.js";

type NoticeTone = "error" | "success";

interface Notice {
  text: string;
  tone: NoticeTone;
}

const notice = (text: string, tone: NoticeTone): Notice => ({ text, tone });

export const load = (async ({ request, url }) => {
  const { actor } = await loadAdminActor(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "report",
    targetType: "report",
  });

  const result = await runServerEffect(
    readAdminHome({ actor, now: new Date() })
  );
  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }

  const home = result.value;
  const can = loadCan(actor);
  // The setup read is separate, so a failed setup read still shows the queues.
  // A failed setup read names no setup step. See lib/admin/home.ts.
  const setup = await readAdminSetup({ actor, term: home.term });
  const setupInput = {
    facts: setup.ok
      ? { ok: true as const, value: setup.value.facts }
      : { ok: false as const },
    term: home.term,
  };

  return {
    blockedStaff: setup.ok ? setup.value.blocked : [],
    canResend: can("account", "update"),
    cards: home.cards,
    counts: home.counts,
    failedNotices: home.failedNotices,
    nextAction: nextAdminAction(setupInput),
    // The failed notice card links back here with the filter in the URL.
    noticeFilter: url.searchParams.get("notice") === "failed" ? "failed" : "",
    resendForm: await superValidate(
      { noticeId: "" },
      zod4(resendNoticeSchema),
      { errors: false }
    ),
    setupChecks: adminSetupChecks(setupInput),
    term: home.term,
    unreadNotices: home.unreadNotices,
  };
}) satisfies PageServerLoad;

export const actions = {
  /**
   * The daily sweep. An outside scheduler may call this action with an Admin
   * session. Nothing runs on a timer inside the app.
   */
  runJobs: async ({ request }) => {
    const { actor } = await loadAdminActor(request.headers);
    await requirePermission({
      action: "update",
      actor,
      resource: "account",
      targetId: actor.userId,
      targetType: "user",
    });
    const now = new Date();
    // The outbox drain runs before the send, so a queued notice becomes an
    // email in the same daily action.
    const sweep = await runServerEffect(
      Effect.gen(function* dailyJobs() {
        const expired = yield* expireOffers({
          actor,
          now: now.toISOString(),
        });
        const notices = yield* deliverNoticeOutbox({ now });
        const emails = yield* sendQueuedNotices({ now });
        return { emails, expired, notices };
      })
    );
    if (!sweep.ok) {
      return fail(appErrorStatus(sweep.error), {
        announce: "",
        notice: notice(
          fill(feedback.runDailyJobs.failure, {
            reason: appErrorMessage(sweep.error),
          }),
          "error"
        ),
      });
    }
    const { emails, expired, notices } = sweep.value;
    return {
      announce: feedback.runDailyJobs.announce,
      notice: notice(
        fill(feedback.runDailyJobs.success, {
          emails: String(emails.sent),
          failed: String(emails.failed),
          notices: String(notices.length),
          offers: String(expired.expired),
        }),
        "success"
      ),
    };
  },
  resend: async ({ request }) => {
    const { actor } = await loadAdminActor(request.headers);
    const resendForm = await superValidate(request, zod4(resendNoticeSchema));
    await requirePermission({
      action: "update",
      actor,
      resource: "account",
      targetId: actor.userId,
      targetType: "user",
    });

    if (!resendForm.valid) {
      return fail(400, { announce: "", notice: null, resendForm });
    }

    const result = await runServerEffect(
      retryNotice({
        actor,
        id: resendForm.data.noticeId,
        now: new Date(),
      })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        announce: "",
        notice: notice(feedback.resendFailedNotice.failure, "error"),
        resendForm,
      });
    }

    return {
      announce: feedback.resendFailedNotice.announce,
      notice: notice(feedback.resendFailedNotice.success, "success"),
      resendForm,
    };
  },
} satisfies Actions;
