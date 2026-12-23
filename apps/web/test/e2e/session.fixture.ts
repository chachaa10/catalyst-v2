import { randomBytes } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import { makeSignature } from "better-auth/crypto";

const SESSION_TTL_MS = 60 * 60 * 1000;

export const createSignedSessionCookie = async (
  db: Database,
  userId: bigint
) => {
  const secret = process.env.BETTER_AUTH_SECRET ?? "";

  if (secret === "") {
    throw new Error("Missing BETTER_AUTH_SECRET for e2e session.");
  }

  const token = randomBytes(32).toString("hex");

  await db.session.create({
    data: {
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      token,
      userId,
    },
  });

  return {
    name: "better-auth.session_token",
    value: `${token}.${await makeSignature(token, secret)}`,
  };
};
