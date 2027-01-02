import type { RateLimitState } from "@catalyst-v2/core/database";

export type RateLimitKind = "ai" | "api" | "auth";

const authActionPaths = new Set([
  "/activate",
  "/forgot-password",
  "/login",
  "/login/mfa",
  "/reset-password",
  "/sign-up/company-representative",
  "/terms-and-conditions/acknowledge",
  "/verify-email",
]);

export const rateLimitKindFor = (pathname: string, method = "GET") => {
  if (method === "POST" && authActionPaths.has(pathname)) {
    return "auth";
  }

  if (pathname === "/api/auth" || pathname.startsWith("/api/auth/")) {
    return null;
  }

  if (pathname === "/api/ai" || pathname.startsWith("/api/ai/")) {
    return "ai";
  }

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return "api";
  }

  return null;
};

export const rateLimitKey = (
  kind: RateLimitKind,
  session: { user: { id: string } } | null,
  clientAddress: string
) => {
  const userId = session?.user.id;

  return userId === undefined || userId.length === 0
    ? `${kind}:ip:${clientAddress}`
    : `${kind}:user:${userId}`;
};

export const rateLimitHeaders = (state: RateLimitState) => ({
  "X-RateLimit-Limit": String(state.limit),
  "X-RateLimit-Remaining": String(state.remaining),
  "X-RateLimit-Reset": String(Math.ceil(state.resetAt / 1000)),
});

export const tooManyRequests = (state: RateLimitState) =>
  new Response("Too many requests. Try again later.", {
    headers: {
      ...rateLimitHeaders(state),
      "Retry-After": String(state.retryAfter),
    },
    status: 429,
  });
