import { createAuth } from "@catalyst-v2/auth";
import type { RenderAuthEmail } from "@catalyst-v2/auth";

import { ENV } from "./env.server";
import { renderAuthEmail } from "./lib/email-templates.server";
import { MailError, sendMail } from "./lib/mail.server";
import { db as database } from "./lib/server/database.server";

export const db = database;

const renderEmail: RenderAuthEmail = ({ code, kind, name, url }) =>
  renderAuthEmail({ code, kind, name, url });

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

const authEmailOptional =
  ENV.APP_ENV === "development" || ENV.APP_ENV === "test";

const smtpConfigured =
  (ENV.SMTP_USER ?? "") !== "" && (ENV.SMTP_PASSWORD ?? "") !== "";

export const auth = createAuth(
  {
    BETTER_AUTH_SECRET: ENV.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: ENV.BETTER_AUTH_URL,
    renderEmail,
    sendEmail: async (message) => {
      if (authEmailOptional && !smtpConfigured) {
        return;
      }

      await sendMail(message).catch(failAuthEmailFor(message.subject));
    },
  },
  db
);
