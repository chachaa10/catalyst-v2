import type { RateLimitState } from "@catalyst-v2/db";

export type RateLimitKind = "ai" | "api";

/**
 * Match a request path to one budget.
 *
 * Auth routes return null because Better Auth applies its own rule. Every
 * other API and RPC route uses the general budget. Page requests stay
 * unlimited.
 */
export const rateLimitKindFor = (pathname: string): RateLimitKind | null => {
  if (pathname === "/api/auth" || pathname.startsWith("/api/auth/")) {
    return null;
  }

  if (pathname === "/api/ai" || pathname.startsWith("/api/ai/")) {
    return "ai";
  }

  if (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/rpc" ||
    pathname.startsWith("/rpc/")
  ) {
    return "api";
  }

  return null;
};

/**
 * Build the counter key.
 *
 * Signed-in users get one bucket per user and route kind. Anonymous requests
 * get one bucket per client address and route kind.
 */
export const rateLimitKey = (
  kind: RateLimitKind,
  session: { user: { id: string } } | null,
  clientAddress: string
): string => {
  const userId = session?.user.id;
  return userId ? `${kind}:user:${userId}` : `${kind}:ip:${clientAddress}`;
};

export const rateLimitHeaders = (
  state: RateLimitState
): Record<string, string> => ({
  "X-RateLimit-Limit": String(state.limit),
  "X-RateLimit-Remaining": String(state.remaining),
  "X-RateLimit-Reset": String(Math.ceil(state.resetAt / 1000)),
});

export const tooManyRequests = (state: RateLimitState): Response =>
  new Response("Too many requests. Try again later.", {
    headers: {
      ...rateLimitHeaders(state),
      "Retry-After": String(state.retryAfter),
    },
    status: 429,
  });
