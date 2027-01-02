import { RATE_LIMITS, consumeRateLimit } from "@catalyst-v2/core/database";
import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

export const consumeEmailResendLimits = (input: {
  readonly actorId: string;
  readonly database: Database;
  readonly recipientEmail: string;
}) =>
  Effect.gen(function* consumeEmailResendLimitsEffect() {
    const account = input.recipientEmail.trim().toLowerCase();

    const recipient = yield* Effect.tryPromise(
      async () =>
        await consumeRateLimit(
          input.database,
          `email:resend:recipient:${account}`,
          RATE_LIMITS.resendRecipient
        )
    );

    if (!recipient.allowed) {
      return {
        allowed: false as const,
        reason: "recipient" as const,
        retryAfter: recipient.retryAfter,
      };
    }

    const user = yield* Effect.tryPromise(
      async () =>
        await consumeRateLimit(
          input.database,
          `email:resend:user:${input.actorId}`,
          RATE_LIMITS.resendUser
        )
    );

    if (!user.allowed) {
      return {
        allowed: false as const,
        reason: "user" as const,
        retryAfter: user.retryAfter,
      };
    }

    return { allowed: true as const };
  });
