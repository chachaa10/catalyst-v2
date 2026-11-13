import { createAuth } from "@catalyst-v2/auth";
import type { RenderAuthEmail } from "@catalyst-v2/auth";
import { createPrismaClient } from "@catalyst-v2/db";

import { ENV } from "./env.server";
import { renderAuthEmail } from "./lib/email-templates.server";
import { MailError, sendMail } from "./lib/mail.server";

export const db = createPrismaClient(ENV);

const renderEmail: RenderAuthEmail = ({ kind, name, url }) =>
  renderAuthEmail({ kind, name, url });

export const auth = createAuth(
  {
    BETTER_AUTH_SECRET: ENV.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: ENV.BETTER_AUTH_URL,
    renderEmail,
    sendEmail: async (message) => {
      await sendMail(message).catch((error: unknown) => {
        console.error("Auth email failed", {
          code: error instanceof MailError ? error.code : undefined,
          error: error instanceof Error ? error.message : error,
          retryable: error instanceof MailError ? error.retryable : undefined,
          subject: message.subject,
        });
        throw new Error("The email service is unavailable. Try again later.", {
          cause: error,
        });
      });
    },
  },
  db
);
