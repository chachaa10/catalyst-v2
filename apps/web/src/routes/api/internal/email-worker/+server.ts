import { createHash, timingSafeEqual } from "node:crypto";

import { runOfferDeadlineJobs } from "@catalyst-v2/core/applications";
import { deactivateExpiredGraduates } from "@catalyst-v2/core/identity";
import {
  runPostingDeadlineJobs,
  runScheduledPostingPublications,
} from "@catalyst-v2/core/internships";
import { observeSystemHealth } from "@catalyst-v2/core/notifications";
import { dispatchBroadcasts } from "@catalyst-v2/core/placements";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { runEmailWorker } from "#lib/server/email-worker.server.ts";
import { runAcademicTransitions } from "#lib/server/term-transition-worker.server.ts";
import { ENV } from "@/env.server";

const hashSecret = (value: string) =>
  createHash("sha256").update(value).digest();

const authorized = (request: Request) => {
  const supplied = request.headers.get("x-catalyst-worker-secret") ?? "";
  const expected = ENV.BETTER_AUTH_SECRET;

  if (supplied === "" || expected === "") {
    return false;
  }

  return timingSafeEqual(hashSecret(supplied), hashSecret(expected));
};

export const POST = async ({ request }: { request: Request }) => {
  if (!authorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const graduates = await runServerEffect(deactivateExpiredGraduates());

  if (!graduates.ok) {
    console.error("Graduate deactivation failed", graduates.error);

    return Response.json(
      { error: "Graduate deactivation failed." },
      { status: 500 }
    );
  }

  const broadcasts = await runServerEffect(dispatchBroadcasts());

  if (!broadcasts.ok) {
    console.error("Scheduled announcement delivery failed", broadcasts.error);
  }

  const result = await runEmailWorker();
  const observation = await runServerEffect(observeSystemHealth());

  if (!observation.ok) {
    console.error("System Health observation failed", observation.error);
  }

  if (!result.ok) {
    console.error("Email worker failed", result.error);

    return Response.json(
      { error: "The email worker failed." },
      { status: 500 }
    );
  }

  const transitions = await runAcademicTransitions();

  const publications = await runServerEffect(
    runScheduledPostingPublications({})
  );

  if (!publications.ok) {
    console.error("Scheduled posting publication failed", publications.error);

    return Response.json(
      { error: "Scheduled posting publication failed." },
      { status: 500 }
    );
  }

  const deadlines = await runServerEffect(runPostingDeadlineJobs({}));

  if (!deadlines.ok) {
    console.error("Posting deadline jobs failed", deadlines.error);

    return Response.json(
      { error: "Posting deadline jobs failed." },
      { status: 500 }
    );
  }

  const offers = await runServerEffect(runOfferDeadlineJobs({}));

  if (!offers.ok) {
    console.error("Offer deadline jobs failed", offers.error);

    return Response.json(
      { error: "Offer deadline jobs failed." },
      { status: 500 }
    );
  }

  return Response.json({
    ...result.value,
    broadcasts: broadcasts.ok ? broadcasts.value : null,
    graduates: graduates.value,
    deadlines: deadlines.value,
    offers: offers.value,
    transitions,
    publications: publications.value,
  });
};
