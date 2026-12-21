import { command, getRequestEvent } from "$app/server";
import { acknowledgeTerms, getActor } from "@catalyst-v2/core/identity";
import { acknowledgeTermsSchema } from "@catalyst-v2/core/identity/contract";
import { AppError } from "@catalyst-v2/core/shared/errors";
import { Schema } from "effect";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { roleHomeFor } from "#lib/server/role-guard.ts";

export type TermsAcknowledgementResult =
  | { readonly ok: true; readonly redirect: string }
  | {
      readonly ok: false;
      readonly code: "CONFLICT" | "INTERNAL";
      readonly message: string;
    };

const conflictMessage =
  "The Terms changed. Read the current Terms and try again.";

const internalMessage =
  "Could not record your Terms acknowledgement. Try again.";

const failure = (code: "CONFLICT" | "INTERNAL", message: string) =>
  ({ code, message, ok: false }) satisfies TermsAcknowledgementResult;

const acknowledgeForSession: (input: {
  readonly token: string;
}) => Promise<TermsAcknowledgementResult> = async ({ token }) => {
  const { locals } = getRequestEvent();
  const { session } = locals;

  if (session?.user.emailVerified !== true) {
    return failure("INTERNAL", internalMessage);
  }

  const actorResult = await runServerEffect(
    getActor({ userId: session.user.id })
  );

  if (!actorResult.ok || actorResult.value === null) {
    return failure("INTERNAL", internalMessage);
  }

  const actor = actorResult.value;

  const accepted = await runServerEffect(
    acknowledgeTerms({
      actor,
      requestId: `terms-acknowledgement:${token}`,
      token,
    })
  );

  if (!accepted.ok) {
    if (
      accepted.error instanceof AppError &&
      accepted.error.code === "CONFLICT"
    ) {
      return failure("CONFLICT", conflictMessage);
    }

    locals.log.error(
      accepted.error instanceof Error
        ? accepted.error
        : new Error(String(accepted.error))
    );

    return failure("INTERNAL", internalMessage);
  }

  return { ok: true, redirect: roleHomeFor(actor.role) };
};

export const acknowledgeTermsForSession = command(
  Schema.toStandardSchemaV1(
    Schema.Struct({ token: acknowledgeTermsSchema.fields.token })
  ),
  acknowledgeForSession
);
