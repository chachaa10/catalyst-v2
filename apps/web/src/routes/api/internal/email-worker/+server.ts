import { createHash, timingSafeEqual } from "node:crypto";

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

  const result = await runEmailWorker();

  if (!result.ok) {
    console.error("Email worker failed", result.error);

    return Response.json(
      { error: "The email worker failed." },
      { status: 500 }
    );
  }

  const transitions = await runAcademicTransitions();

  return Response.json({
    ...result.value,
    transitions,
  });
};
