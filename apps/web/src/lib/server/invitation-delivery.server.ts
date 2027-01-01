import { dispatchInvitation } from "@catalyst-v2/core/identity";
import { Effect } from "effect";

import { renderInvitationEmail } from "#lib/email-templates.server.ts";
import { MailError, classifyMailError, sendMail } from "#lib/mail.server.ts";
import { ENV } from "@/env.server";

import { runServerEffect } from "./effect-result.server";

const classify = (error: MailError) => {
  const deliveryClass = classifyMailError(error);

  if (deliveryClass === "quota") {
    return "quota" as const;
  }

  if (deliveryClass === "uncertain") {
    return "uncertain" as const;
  }

  return deliveryClass === "transient"
    ? ("transient" as const)
    : ("failed" as const);
};

export const deliverInvitationEffect = (email?: string) =>
  dispatchInvitation({
    email,
    secret: ENV.BETTER_AUTH_SECRET,
    send: ({ email: to, token, idempotencyKey }) =>
      Effect.tryPromise({
        catch: (cause) =>
          cause instanceof MailError ? classify(cause) : ("uncertain" as const),
        try: async () => {
          const url = new URL("/activate", ENV.BETTER_AUTH_URL);
          url.searchParams.set("token", token);
          const message = renderInvitationEmail({ url: url.href });
          await sendMail({ to, ...message }, { idempotencyKey });
        },
      }).pipe(
        Effect.match({
          onFailure: (status) => status,
          onSuccess: () => "accepted" as const,
        })
      ),
  }).pipe(Effect.catchCause(() => Effect.succeed("failed" as const)));

export const deliverInvitation = async (email?: string) => {
  const result = await runServerEffect(deliverInvitationEffect(email));

  if (!result.ok) {
    console.error("Invitation dispatch failed", result.error);

    return "failed";
  }

  return result.value;
};
