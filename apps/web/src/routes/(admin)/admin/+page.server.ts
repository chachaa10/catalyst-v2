import { getActiveTerm } from "@catalyst-v2/core/academics";
import type { TermDetail } from "@catalyst-v2/core/academics";
import {
  expireOffers,
  runOfferDeadlineJobs,
} from "@catalyst-v2/core/applications";
import { purgeExpiredFiles } from "@catalyst-v2/core/documents";
import {
  noticeRetrySchema,
  readNoticeRecipientEmail,
  retryNotice,
} from "@catalyst-v2/core/notifications";
import { readAdminHome } from "@catalyst-v2/core/reporting";
import { fail, redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import type {
  AdminSetupFacts,
  AdminTermFact,
} from "#lib/features/admin/home.ts";
import { failWith, formRecord, readOf } from "#lib/server/admin-load.server.ts";
import type { ReadResult } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { readAdminSetup } from "#lib/server/admin/setup-facts.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { runEmailWorker } from "#lib/server/email-worker.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";
import { consumeEmailResendLimits } from "#lib/server/rate-limit-actions.server.ts";
import { db } from "@/services";

import type { Actions, PageServerLoad } from "./$types";

const termFactOf = (term: TermDetail | null) => {
  const fact: AdminTermFact | null =
    term === null
      ? null
      : {
          code: term.code,
          endsAt: term.endsAt.toISOString(),
          id: term.id,
          name: term.name,
          startsAt: term.startsAt.toISOString(),
          state: term.state,
        };

  return fact;
};

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const queueFilter = url.searchParams.get("queue");

  const deferred = (async () => {
    const [homeResult, termResult] = await Promise.all([
      runServerEffect(
        readAdminHome({
          actor,
          now: new Date(),
          queue: queueFilter,
        })
      ),
      runServerEffect(getActiveTerm({ actor })),
    ]);

    const term = termFactOf(termResult.ok ? termResult.value : null);
    const setup = await readAdminSetup({ actor, term });

    const facts: AdminSetupFacts | undefined = setup.ok
      ? setup.value?.facts
      : undefined;

    const setupFacts: ReadResult<AdminSetupFacts> = facts
      ? { ok: true, value: facts }
      : { message: "The setup status did not load.", ok: false };

    return {
      home: readOf(homeResult),
      setupFacts,
      term,
    };
  })();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  resend: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(noticeRetrySchema, { errors: "all" })(
        formRecord(formData)
      )
    );

    if (!decoded.ok) {
      const failure = diagnose(decoded.error, { id: "notice" });

      return fail(failure.status ?? 400, {
        error: failure.message,
        fieldErrors: failure.fieldErrors ?? {},
      });
    }

    const recipient = await runServerEffect(
      readNoticeRecipientEmail({ actor, id: decoded.value.id })
    );

    if (!recipient.ok) {
      return fail(503, {
        error: "Could not check the resend limit. Try again later.",
        fieldErrors: {},
      });
    }

    if (recipient.value !== null) {
      const limited = await runServerEffect(
        consumeEmailResendLimits({
          actorId: actor.userId,
          database: db,
          recipientEmail: recipient.value,
        })
      );

      if (!limited.ok) {
        return fail(503, {
          error: "Could not check the resend limit. Try again later.",
          fieldErrors: {},
        });
      }

      if (!limited.value.allowed) {
        return fail(429, {
          error:
            limited.value.reason === "recipient"
              ? "Wait a minute before resending to this recipient."
              : "You reached the hourly resend limit. Try again later.",
          fieldErrors: {},
        });
      }
    }

    const result = await runServerEffect(
      retryNotice({ actor, id: decoded.value.id, now: new Date() })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Notice resent. The failed notice was sent again.", {
      title: "Notice resent",
    });

    return redirect(307, "/admin#failed-notices");
  },
  runJobs: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const now = new Date();

    const expired = await runServerEffect(
      expireOffers({ actor, now: now.toISOString() })
    );

    if (!expired.ok) {
      return failWith(expired.error);
    }

    const offerJobs = await runServerEffect(runOfferDeadlineJobs({ now }));

    if (!offerJobs.ok) {
      return failWith(offerJobs.error);
    }

    const delivered = await runEmailWorker({ now });

    if (!delivered.ok) {
      return failWith(delivered.error);
    }

    const purged = await runServerEffect(purgeExpiredFiles({ limit: 10, now }));

    if (!purged.ok) {
      return failWith(purged.error);
    }

    const removedFiles = purged.value.removed;

    const fileSentence =
      removedFiles > 0
        ? ` ${removedFiles} expired ${removedFiles === 1 ? "file was" : "files were"} removed.`
        : "";

    setFlash(
      cookies,
      `Daily jobs done. Expired offers were closed and queued notices were sent.${fileSentence}`,
      { title: "Daily jobs done" }
    );

    return redirect(307, "/admin");
  },
} satisfies Actions;
