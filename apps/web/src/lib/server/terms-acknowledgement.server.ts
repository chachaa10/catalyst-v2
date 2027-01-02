import { getRequestEvent } from "$app/server";
import { acknowledgeTerms } from "@catalyst-v2/core/identity";
import { AppError } from "@catalyst-v2/core/shared/errors";

import { runServerEffect } from "./effect-result.server";
import {
  invalidateRequestTerms,
  loadRequestActor,
} from "./request-identity.server";
import { roleHomeFor } from "./role-guard";

export type TermsAcknowledgementResult =
  | { readonly ok: true; readonly redirect: string }
  | {
      readonly ok: false;
      readonly code: "CONFLICT" | "INTERNAL";
      readonly message: string;
    };

const conflictMessage =
  "The Terms changed. Read the current Terms and try again.";

export const termsAcknowledgementInternalMessage =
  "Could not record your Terms acknowledgement. Try again.";

const failure = (code: "CONFLICT" | "INTERNAL", message: string) =>
  ({ code, message, ok: false }) satisfies TermsAcknowledgementResult;

export const acknowledgeTermsRequest: (
  token: string
) => Promise<TermsAcknowledgementResult> = async (token) => {
  const { locals } = getRequestEvent();
  const { session } = locals;

  if (session?.user.emailVerified !== true) {
    return failure("INTERNAL", termsAcknowledgementInternalMessage);
  }

  const actorResult = await loadRequestActor(session.user.id);

  if (!actorResult.ok || actorResult.value === null) {
    return failure("INTERNAL", termsAcknowledgementInternalMessage);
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

    return failure("INTERNAL", termsAcknowledgementInternalMessage);
  }

  invalidateRequestTerms(actor.userId);

  return { ok: true, redirect: roleHomeFor(actor.role) };
};
