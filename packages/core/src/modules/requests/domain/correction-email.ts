import type { NoticeMessage } from "@core/modules/notifications/notifications.public";

export const correctionEmailVerificationLink = (input: {
  baseUrl?: string | undefined;
  token: string;
}) => {
  const origin = (input.baseUrl ?? "").trim().replace(/\/+$/u, "");

  return `${origin}/verify-email?token=${encodeURIComponent(input.token)}`;
};

export const correctionEmailVerificationMessage = (input: {
  baseUrl?: string | undefined;
  email: string;
  token: string;
}) =>
  ({
    subject: "Verify your new email address",
    text: [
      "The school approved a correction to change your Catalyst account email address.",
      `Open this link to prove you own ${input.email}:`,
      correctionEmailVerificationLink({
        baseUrl: input.baseUrl,
        token: input.token,
      }),
      "This link works once and expires after 24 hours.",
    ].join("\n\n"),
    to: input.email,
  }) satisfies NoticeMessage;

export const correctionDecisionMessage = (input: {
  decision: "approved" | "rejected" | "under_review";
  email: string;
  reason: string;
}) => {
  const subject =
    input.decision === "under_review"
      ? "Account correction needs clarification"
      : `Account correction ${input.decision}`;

  let outcome =
    "Read the notice in your Catalyst portal and update the request if needed.";

  if (input.decision === "approved") {
    outcome = "The approved values are now on your account.";
  } else if (input.decision === "rejected") {
    outcome = "Your account details stayed the same.";
  }

  return {
    subject,
    text: `${subject}.\n\n${input.reason}\n\n${outcome}`,
    to: input.email,
  } satisfies NoticeMessage;
};
