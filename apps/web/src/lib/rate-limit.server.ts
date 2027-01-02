import type { RateLimitState } from "@catalyst-v2/core/database";

export type RateLimitKind =
  | "ai"
  | "api"
  | "auth"
  | "bulkEmail"
  | "export"
  | "message"
  | "upload";

export interface RateLimitRequest {
  readonly action?: string | null | undefined;
  readonly contentType?: string | null | undefined;
  readonly method?: string | undefined;
  readonly pathname: string;
}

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

const exportPathPattern =
  /^\/(?:admin\/audit\/export|admin\/terms\/[^/]+\/[^/]+\/export|adviser\/placements\/export\/[^/]+|auditor\/reports\/export|student\/records\/[^/]+\/export)$/u;
const inboxThreadPattern =
  /^\/(?:student|company-representative)\/inbox\/[^/]+$/u;

const isUploadRequest = (
  request: Required<Pick<RateLimitRequest, "method">> & RateLimitRequest
) =>
  request.method === "POST" &&
  (request.contentType ?? "").toLowerCase().startsWith("multipart/form-data");

export const rateLimitKindFor = (
  request: RateLimitRequest
): RateLimitKind | null => {
  const method = request.method ?? "GET";
  const { pathname } = request;

  if (method === "POST" && authActionPaths.has(pathname)) {
    return "auth";
  }

  if (pathname === "/api/auth" || pathname.startsWith("/api/auth/")) {
    return null;
  }

  if (method === "POST" && inboxThreadPattern.test(pathname)) {
    return "message";
  }

  if (method === "POST" && pathname === "/adviser/questions") {
    return "message";
  }

  if (
    method === "POST" &&
    (pathname === "/admin/staff/invite" ||
      pathname === "/admin/announcements" ||
      (pathname === "/admin" && request.action === "resend") ||
      (pathname === "/admin/students/import" && request.action === "save"))
  ) {
    return "bulkEmail";
  }

  if (exportPathPattern.test(pathname)) {
    return "export";
  }

  if (isUploadRequest({ ...request, method })) {
    return "upload";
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

export const concurrencyKey = (kind: "export" | "upload", key: string) =>
  `concurrency:${kind}:${key}`;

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
