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

const isApiAuthRoute = (pathname: string) =>
  pathname === "/api/auth" || pathname.startsWith("/api/auth/");

const hasApiPrefix = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

const isMessageRequest = (pathname: string, method: string) =>
  method === "POST" &&
  (inboxThreadPattern.test(pathname) || pathname === "/adviser/questions");

const isBulkEmailRequest = (request: RateLimitRequest, method: string) =>
  method === "POST" &&
  (request.pathname === "/admin/staff/invite" ||
    request.pathname === "/admin/announcements" ||
    (request.pathname === "/admin" && request.action === "resend") ||
    (request.pathname === "/admin/students/import" &&
      request.action === "save"));

const isUploadRequest = (request: RateLimitRequest, method: string) =>
  method === "POST" &&
  (request.contentType ?? "").toLowerCase().startsWith("multipart/form-data");

const ruleEntries = [
  {
    kind: "auth",
    matches: (request: RateLimitRequest, method: string) =>
      method === "POST" && authActionPaths.has(request.pathname),
  },
  {
    kind: "message",
    matches: (request: RateLimitRequest, method: string) =>
      isMessageRequest(request.pathname, method),
  },
  {
    kind: "bulkEmail",
    matches: (request: RateLimitRequest, method: string) =>
      isBulkEmailRequest(request, method),
  },
  {
    kind: "export",
    matches: (request: RateLimitRequest) =>
      exportPathPattern.test(request.pathname),
  },
  {
    kind: "upload",
    matches: (request: RateLimitRequest, method: string) =>
      isUploadRequest(request, method),
  },
  {
    kind: "ai",
    matches: (request: RateLimitRequest) =>
      hasApiPrefix(request.pathname, "/api/ai"),
  },
  {
    kind: "api",
    matches: (request: RateLimitRequest) =>
      hasApiPrefix(request.pathname, "/api"),
  },
] satisfies readonly {
  readonly kind: RateLimitKind;
  readonly matches: (request: RateLimitRequest, method: string) => boolean;
}[];

export const rateLimitKindFor = (request: RateLimitRequest) => {
  const method = request.method ?? "GET";

  if (isApiAuthRoute(request.pathname)) {
    return null;
  }

  return (
    ruleEntries.find((rule) => rule.matches(request, method))?.kind ?? null
  );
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
