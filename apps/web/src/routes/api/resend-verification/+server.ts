import { consumeRateLimit, RATE_LIMITS } from "@catalyst-v2/db";
import type { RequestHandler } from "@sveltejs/kit";
import { z } from "zod";

import { auth, db } from "../../../services";

const requestSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
});

const NEUTRAL_MESSAGE =
  "If the account needs verification, an email is on the way.";

const neutralResponse = (): Response =>
  Response.json({ message: NEUTRAL_MESSAGE });

export const POST: RequestHandler = async ({ getClientAddress, request }) => {
  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);

  if (!parsed.success) {
    return neutralResponse();
  }

  let clientAddress = "unknown";
  try {
    clientAddress = getClientAddress();
  } catch {
    clientAddress = "unknown";
  }

  const limit = await consumeRateLimit(
    db,
    `auth:resend:ip:${clientAddress}`,
    RATE_LIMITS.auth
  ).catch(() => null);

  if (limit && !limit.allowed) {
    return Response.json(
      { message: "Too many requests. Try again later." },
      {
        headers: { "Retry-After": String(limit.retryAfter) },
        status: 429,
      }
    );
  }

  const { identifier } = parsed.data;
  let email = identifier;

  if (!identifier.includes("@")) {
    const profile = await db.studentProfile
      .findUnique({
        select: { userId: true },
        where: { studentId: identifier },
      })
      .catch(() => null);

    if (!profile) {
      return neutralResponse();
    }

    const user = await db.user
      .findUnique({
        select: { email: true },
        where: { id: profile.userId },
      })
      .catch(() => null);

    if (!user) {
      return neutralResponse();
    }

    const { email: accountEmail } = user;
    email = accountEmail;
  }

  try {
    await auth.api.sendVerificationEmail({
      body: { callbackURL: "/dashboard", email },
      headers: request.headers,
    });
  } catch {
    return neutralResponse();
  }

  return neutralResponse();
};
