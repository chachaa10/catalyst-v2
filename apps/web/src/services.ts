import { createAuth } from "@catalyst-v2/auth";
import type { RenderAuthEmail } from "@catalyst-v2/auth";
import { createPrismaClient } from "@catalyst-v2/db";

import { ENV } from "./env.server";
import { renderAuthEmail } from "./lib/email-templates.server";
import { MailError, sendMail } from "./lib/mail.server";

export const db = createPrismaClient(ENV);

const renderEmail: RenderAuthEmail = ({ kind, name, url }) =>
  renderAuthEmail({ kind, name, url });

const failAuthEmailFor =
  (subject: string) =>
  ({ cause }: { cause?: unknown }) => {
    console.error("Auth email failed", {
      code: cause instanceof MailError ? cause.code : undefined,
      error: cause instanceof Error ? cause.message : cause,
      retryable: cause instanceof MailError ? cause.retryable : undefined,
      subject,
    });
    throw new Error("The email service is unavailable. Try again later.", {
      cause,
    });
  };

export const auth = createAuth(
  {
    BETTER_AUTH_SECRET: ENV.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: ENV.BETTER_AUTH_URL,
    renderEmail,
    sendEmail: async (message) => {
      await sendMail(message).catch(failAuthEmailFor(message.subject));
    },
  },
  db
);
