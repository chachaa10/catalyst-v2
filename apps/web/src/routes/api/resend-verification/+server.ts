import { consumeRateLimit, RATE_LIMITS } from "@catalyst-v2/db";
import type { RequestHandler } from "@sveltejs/kit";
import { Data, Effect } from "effect";
import { z } from "zod";

import { runServerEffect } from "@/lib/server/effect-result.server";
import { runtime } from "@/lib/server/runtime.server";
import { auth, db } from "@/services";

const requestSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
});

class VerificationFailure extends Data.TaggedError("VerificationFailure")<{
  cause?: unknown;
  message: string;
}> {}

const verificationFailure = ({ cause }: { cause?: unknown }) =>
  new VerificationFailure({
    cause,
    message:
      cause instanceof Error
        ? cause.message
        : "The verification email was not sent.",
  });

const NEUTRAL_MESSAGE =
  "If the account needs verification, an email is on the way.";

const neutralResponse = () => Response.json({ message: NEUTRAL_MESSAGE });

export const POST: RequestHandler = async ({ getClientAddress, request }) => {
  const body: unknown = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);

  if (!parsed.success) {
    return neutralResponse();
  }

  const clientAddress = await runtime.runPromise(
    Effect.match(
      Effect.try(() => getClientAddress()),
      {
        onFailure: () => "unknown",
        onSuccess: (value) => value,
      }
    )
  );

  const limit = await consumeRateLimit(
    db,
    `auth:resend:ip:${clientAddress}`,
    RATE_LIMITS.auth
  ).catch(() => null);

  if (limit && !limit.allowed) {
    return Response.json(
      { message: "Too many requests. Try again later." },
      {
        headers: { "Retry-After": String(limit.retryAfter) },
        status: 429,
      }
    );
  }

  const { identifier } = parsed.data;
  let email = identifier;

  if (!identifier.includes("@")) {
    const profile = await db.studentProfile
      .findFirst({
        select: { userId: true },
        where: { state: "active", studentId: identifier },
      })
      .catch(() => null);

    if (!profile) {
      return neutralResponse();
    }

    const user = await db.user
      .findUnique({
        select: { email: true },
        where: { id: profile.userId ?? "" },
      })
      .catch(() => null);

    if (!user) {
      return neutralResponse();
    }

    const { email: accountEmail } = user;
    email = accountEmail;
  }

  const sent = await runServerEffect(
    Effect.tryPromise({
      catch: (error) => verificationFailure({ cause: error }),
      try: async () =>
        await auth.api.sendVerificationEmail({
          body: { callbackURL: "/dashboard", email },
          headers: request.headers,
        }),
    })
  );

  if (!sent.ok) {
    console.error("Verification email send failed", {
      error: verificationFailure({ cause: sent.error }).message,
    });
  }

  return neutralResponse();
};
