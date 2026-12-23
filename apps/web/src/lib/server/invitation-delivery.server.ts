import { dispatchInvitation } from "@catalyst-v2/core/identity";
import { Effect } from "effect";

import { MailError, sendMail } from "#lib/mail.server.ts";
import { ENV } from "@/env.server";

import { runServerEffect } from "./effect-result.server";

const classify = (error: MailError) => {
  if (/quota|daily limit|rate limit/iu.test(error.message)) {
    return "quota" as const;
  }

  if (["ETIMEDOUT", "ECONNRESET", "EPIPE", "ESOCKET"].includes(error.code)) {
    return "uncertain" as const;
  }

  return error.retryable ? ("transient" as const) : ("failed" as const);
};

export const deliverInvitation = async (email?: string) => {
  const result = await runServerEffect(
    dispatchInvitation({
      email,
      secret: ENV.BETTER_AUTH_SECRET,
      send: ({ email: to, token, idempotencyKey }) =>
        Effect.tryPromise({
          catch: (cause) =>
            cause instanceof MailError
              ? classify(cause)
              : ("uncertain" as const),
          try: async () => {
            const url = new URL("/activate", ENV.BETTER_AUTH_URL);
            url.searchParams.set("token", token);
            await sendMail(
              {
                to,
                subject: "Activate your Catalyst account",
                text: `Set your permanent password within three days using this link: ${url.href}`,
              },
              { idempotencyKey }
            );
          },
        }).pipe(
          Effect.match({
            onFailure: (status) => status,
            onSuccess: () => "accepted" as const,
          })
        ),
    })
  );

  if (!result.ok) {
    console.error("Invitation dispatch failed", result.error);

    return "failed";
  }

  return result.value;
};
