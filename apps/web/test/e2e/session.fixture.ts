import { randomBytes } from "node:crypto";

import { createPrismaClient } from "@catalyst-v2/db";
import type { Database } from "@catalyst-v2/db";
import type { BrowserContext } from "@playwright/test";
import { makeSignature } from "better-auth/crypto";

import { baseURL, e2eDatabaseUrl, guardE2eDatabase } from "./env";

const SESSION_TTL_MS = 60 * 60 * 1000;

export const useSeededAdminSession = async (context: BrowserContext) => {
  const db = createPrismaClient({
    DATABASE_URL: guardE2eDatabase(e2eDatabaseUrl()),
  });

  try {
    const admin = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-admin" },
      select: { id: true },
    });

    const cookie = await createSignedSessionCookie(db, admin.id);
    await context.addCookies([{ ...cookie, url: baseURL }]);
  } finally {
    await db.$disconnect();
  }
};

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
