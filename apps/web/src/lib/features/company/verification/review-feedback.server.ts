import { updateVerification } from "@catalyst-v2/core/verification";
import { fail } from "@sveltejs/kit";

import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

export const reviewFailure = (
  cause: unknown,
  labels?: Record<string, string>
) => {
  const failure = diagnose(cause, labels);
  const status = failure.status ?? 500;
  const { message } = failure;

  if (status >= 500) {
    console.error(cause);
  }

  return fail(status, {
    error: message,
    fieldErrors: failure.fieldErrors ?? {},
    message,
  });
};

export const reviewNoteAction = async (
  actor: Parameters<typeof updateVerification>[0],
  body: FormData,
  action: "note" | "clarify"
) => {
  const reference = textOf(body, "reference");
  const text = textOf(body, "text");

  const result = await runServerEffect(
    updateVerification(actor, { action, reference, text })
  );

  if (!result.ok) {
    return reviewFailure(result.error);
  }

  if (!result.value) {
    const message =
      action === "note"
        ? "Claim the request before saving an internal note."
        : "Claim the request before sending a clarification.";

    return fail(409, {
      error: message,
      fieldErrors: { text: "Enter the message on a claimed request." },
      message,
    });
  }

  return {
    message:
      action === "note"
        ? `Internal note saved on ${reference}. The applicant cannot see it.`
        : `Clarification sent to the applicant for ${reference}.`,
    ok: true,
  };
};
