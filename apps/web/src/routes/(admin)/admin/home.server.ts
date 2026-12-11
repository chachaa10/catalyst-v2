import type { Session } from "@catalyst-v2/auth";
import { expireOffers } from "@catalyst-v2/core/applications";
import { getActor } from "@catalyst-v2/core/identity";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  deliverNoticeOutbox,
  retryNotice,
  sendQueuedNotices,
} from "@catalyst-v2/core/notifications";
import { readAdminHome } from "@catalyst-v2/core/reporting";
import { error, redirect } from "@sveltejs/kit";
import { Effect } from "effect";

import { adminSetupChecks, nextAdminAction } from "#lib/admin/home.js";
import { feedback, fill } from "#lib/feedback/register.js";
import { requireRole } from "#lib/server/actor.ts";
import { appErrorMessage, appErrorStatus } from "#lib/server/admin.server.js";
import { readAdminSetup } from "#lib/server/admin/setup-facts.server.js";
import { runServerEffect } from "#lib/server/effect-result.server.js";
import { runtime } from "#lib/server/runtime.server.ts";

interface Notice {
  text: string;
  tone: "error" | "success";
}

const notice = (text: string, tone: Notice["tone"]) => ({ text, tone });

const actors = new WeakMap<object, Promise<Actor | null>>();

export const requestAdminActor = async (locals: {
  session: Session | null;
}) => {
  const { session } = locals;

  if (!session) {
    redirect(307, "/login");
  }

  const { user } = session;

  if (!user.emailVerified) {
    redirect(307, "/login?verify=1");
  }

  let cached = actors.get(locals);

  if (!cached) {
    cached = runtime.runPromise(getActor({ userId: user.id }));
    actors.set(locals, cached);
  }

  return requireRole(await cached, "admin");
};

export const readAdminHomeView = async (actor: Actor) => {
  const result = await runServerEffect(
    readAdminHome({ actor, now: new Date() })
  );

  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }

  const home = result.value;

  const setup = await readAdminSetup({ actor, term: home.term });
  const setupValue = setup.ok && setup.value !== undefined ? setup.value : null;

  const setupInput = {
    facts:
      setupValue === null
        ? { ok: false as const }
        : { ok: true as const, value: setupValue.facts },
    term: home.term,
  };

  return {
    blockedStaff: setupValue?.blocked ?? [],
    cards: home.cards,
    counts: home.counts,
    failedNotices: home.failedNotices,
    nextAction: nextAdminAction(setupInput),
    setupChecks: adminSetupChecks(setupInput),
    term: home.term,
    unreadNotices: home.unreadNotices,
  };
};

export const runDailyJobs = async (actor: Actor) => {
  const now = new Date();

  const sweep = await runServerEffect(
    Effect.gen(function* dailyJobs() {
      const expired = yield* expireOffers({ actor, now: now.toISOString() });
      const notices = yield* deliverNoticeOutbox({ now });
      const emails = yield* sendQueuedNotices({ now });

      return { emails, expired, notices };
    })
  );

  if (!sweep.ok) {
    return {
      announce: "",
      notice: notice(
        fill(feedback.runDailyJobs.failure, {
          reason: appErrorMessage(sweep.error),
        }),
        "error"
      ),
      status: appErrorStatus(sweep.error),
    };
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
    status: 200,
  };
};

export const resendFailedNotice = async (actor: Actor, noticeId: string) => {
  const result = await runServerEffect(
    retryNotice({ actor, id: noticeId, now: new Date() })
  );

  if (!result.ok) {
    return {
      announce: "",
      notice: notice(feedback.resendFailedNotice.failure, "error"),
      status: appErrorStatus(result.error),
    };
  }

  return {
    announce: feedback.resendFailedNotice.announce,
    notice: notice(feedback.resendFailedNotice.success, "success"),
    status: 200,
  };
};
