import { createAuth } from "@catalyst-v2/auth";
import { createPrismaClient } from "@catalyst-v2/db";

import { ENV } from "./env.server";
import { sendMail } from "./lib/mail.server";

export const db = createPrismaClient(ENV);
export const auth = createAuth(
  {
    BETTER_AUTH_SECRET: ENV.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: ENV.BETTER_AUTH_URL,
    sendEmail: async (message) => {
      await sendMail(message);
    },
  },
  db
);
