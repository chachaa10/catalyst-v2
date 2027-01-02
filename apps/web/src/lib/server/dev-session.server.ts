import { randomBytes } from "node:crypto";

import { createDevSession } from "@catalyst-v2/core/identity";
import type { Database } from "@catalyst-v2/db";
import type { Cookies } from "@sveltejs/kit";
import { makeSignature } from "better-auth/crypto";

import { settle } from "#lib/settle.ts";
import { ENV } from "@/env.server";

const SESSION_TTL_SECONDS = 24 * 60 * 60;

export const establishDevSession = async (input: {
  cookies: Cookies;
  database: Database;
  userId: string;
}) => {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

  const created = await settle(async () => {
    await createDevSession(input.database, {
      expiresAt,
      token,
      userId: input.userId,
    });
  });

  if (!created.ok) {
    return false;
  }

  const signature = await settle(
    async () => await makeSignature(token, ENV.BETTER_AUTH_SECRET)
  );

  if (!signature.ok) {
    return false;
  }

  const secure = (ENV.BETTER_AUTH_URL ?? "").startsWith("https://");

  input.cookies.set(
    secure ? "__Secure-better-auth.session_token" : "better-auth.session_token",
    `${token}.${signature.value}`,
    {
      httpOnly: true,
      maxAge: SESSION_TTL_SECONDS,
      path: "/",
      sameSite: "lax",
      secure,
    }
  );

  return true;
};
